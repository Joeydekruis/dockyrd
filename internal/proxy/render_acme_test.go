package proxy

import (
	"encoding/json"
	"testing"
)

// The 0.7.10/0.7.11 edge split exists so Let's Encrypt HTTP-01 on :80 is never
// redirected to HTTPS: a redirect sends validators to a TLS listener that has no
// certificate yet, so every NEW hostname fails issuance forever while
// previously-issued domains keep working — browsers then show
// ERR_SSL_PROTOCOL_ERROR on the new hostnames. This test pins the ACME-critical
// shape of the rendered config so that fix cannot regress silently.
func TestRenderEdgeIsACMESafe(t *testing.T) {
	body, err := Render(RenderInput{
		ACMEEmail:     "ops@example.com",
		PanelHost:     "panel.example.com",
		PanelUpstream: "127.0.0.1:8000",
		AppRoutes: []AppRoute{
			{Hostname: "app.example.com", UpstreamDial: "127.0.0.1:9000"},
			{Hostname: "other.example.com", UpstreamDial: "127.0.0.1:9001"},
		},
		StaticRoutes: []StaticRoute{{Hostname: "static.example.com", Root: "/srv/sites/demo"}},
	})
	if err != nil {
		t.Fatal(err)
	}

	var doc struct {
		Apps struct {
			HTTP struct {
				Servers map[string]struct {
					Listen         []string `json:"listen"`
					Routes         []any    `json:"routes"`
					AutomaticHTTPS struct {
						DisableRedirects bool `json:"disable_redirects"`
					} `json:"automatic_https"`
				} `json:"servers"`
			} `json:"http"`
		} `json:"apps"`
	}
	if err := json.Unmarshal(body, &doc); err != nil {
		t.Fatal(err)
	}

	plain, ok := doc.Apps.HTTP.Servers["dy_http"]
	if !ok {
		t.Fatal("dy_http server missing from render")
	}
	if len(plain.Listen) != 1 || plain.Listen[0] != ":80" {
		t.Fatalf("dy_http listen=%v, want exactly [:80] (sharing :443 reintroduces the ACME redirect bug)", plain.Listen)
	}
	if !plain.AutomaticHTTPS.DisableRedirects {
		t.Fatal("dy_http must set automatic_https.disable_redirects: HTTP-01 challenge requests must not be redirected to HTTPS")
	}
	if len(plain.Routes) != 0 {
		t.Fatalf("dy_http routes=%d, want 0 (routes here can shadow or redirect /.well-known/acme-challenge/*)", len(plain.Routes))
	}

	secure, ok := doc.Apps.HTTP.Servers["dy_https"]
	if !ok {
		t.Fatal("dy_https server missing from render")
	}
	if len(secure.Listen) != 1 || secure.Listen[0] != ":443" {
		t.Fatalf("dy_https listen=%v, want exactly [:443]", secure.Listen)
	}
	// Caddy reads disable_redirects from the HTTPS (domain-owning) server when
	// creating automatic HTTP->HTTPS redirects; set only on dy_http it is
	// ignored and Caddy appends a catch-all 308 route to :80 that blocks
	// HTTP-01 for every new hostname (ERR_SSL_PROTOCOL_ERROR).
	if !secure.AutomaticHTTPS.DisableRedirects {
		t.Fatal("dy_https must set automatic_https.disable_redirects: Caddy creates the :80 catch-all redirect from the HTTPS server's flag")
	}
}
