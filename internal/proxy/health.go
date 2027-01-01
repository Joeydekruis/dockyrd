package proxy

import (
	"bytes"
	"crypto/tls"
	"crypto/x509"
	"net"
	"net/http"
	"strings"
	"time"
)

const acmeProbePath = "/.well-known/acme-challenge/dockyrd-probe"

// ACMEChallengeBlocked reports whether plain HTTP for the hostname redirects to HTTPS
// before a certificate exists (breaks Let's Encrypt HTTP-01).
func ACMEChallengeBlocked(hostname string) bool {
	hostname = strings.TrimSpace(hostname)
	if hostname == "" {
		return false
	}
	client := &http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	req, err := http.NewRequest(http.MethodGet, "http://127.0.0.1"+acmeProbePath, nil)
	if err != nil {
		return false
	}
	req.Host = hostname
	resp, err := client.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode < 300 || resp.StatusCode >= 400 {
		return false
	}
	loc := strings.ToLower(strings.TrimSpace(resp.Header.Get("Location")))
	return strings.HasPrefix(loc, "https://")
}

// TLSHealthy reports whether :443 serves a certificate matching hostname locally.
func TLSHealthy(hostname string) bool {
	hostname = strings.TrimSpace(hostname)
	if hostname == "" {
		return true
	}
	dialer := net.Dialer{Timeout: 5 * time.Second}
	conn, err := tls.DialWithDialer(&dialer, "tcp", net.JoinHostPort("127.0.0.1", "443"), &tls.Config{
		ServerName:         hostname,
		InsecureSkipVerify: true,
	})
	if err != nil {
		return false
	}
	state := conn.ConnectionState()
	_ = conn.Close()
	if len(state.PeerCertificates) == 0 {
		return false
	}
	return certMatchesHostname(hostname, state.PeerCertificates[0])
}

// plainHTTPFingerprint is Go's plaintext answer when an HTTP request hits a TLS
// listener. Seeing it on :443 means the port speaks TLS — NOT plain HTTP.
var plainHTTPFingerprint = []byte("Client sent an HTTP request to an HTTPS server")

// classifyPlainHTTP443 reports whether bytes read from :443 after a plaintext
// probe mean the port serves cleartext HTTP.
func classifyPlainHTTP443(buf []byte) bool {
	if len(buf) == 0 {
		return false
	}
	if bytes.Contains(buf, plainHTTPFingerprint) {
		// A healthy TLS listener answering our plaintext GET.
		return false
	}
	return bytes.HasPrefix(buf, []byte("HTTP/"))
}

// PlainHTTPOn443 reports whether something on :443 responds like cleartext HTTP (broken edge bootstrap).
// Go's net/http answers a plaintext request to a TLS listener with a plaintext
// 400 ("Client sent an HTTP request to an HTTPS server.") that starts with
// "HTTP/" — without the fingerprint exclusion below, every healthy edge looked
// broken and SyncEdgeFromDB recreated dy-proxy every repair tick.
func PlainHTTPOn443() bool {
	conn, err := net.DialTimeout("tcp", net.JoinHostPort("127.0.0.1", "443"), 3*time.Second)
	if err != nil {
		return false
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(3 * time.Second))
	if _, err := conn.Write([]byte("GET / HTTP/1.0\r\nHost: probe.local\r\n\r\n")); err != nil {
		return false
	}
	var buf []byte
	tmp := make([]byte, 512)
	for len(buf) < 2048 {
		n, readErr := conn.Read(tmp)
		if n > 0 {
			buf = append(buf, tmp[:n]...)
		}
		if readErr != nil {
			break
		}
	}
	return classifyPlainHTTP443(buf)
}

func certMatchesHostname(hostname string, leaf *x509.Certificate) bool {
	if err := leaf.VerifyHostname(hostname); err == nil {
		return true
	}
	h := strings.ToLower(strings.TrimSuffix(hostname, "."))
	for _, name := range leaf.DNSNames {
		if strings.EqualFold(name, h) {
			return true
		}
	}
	return strings.EqualFold(leaf.Subject.CommonName, h)
}
