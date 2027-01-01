package deploy

import (
	"strings"
	"testing"
)

func TestScrubEnvValues(t *testing.T) {
	tests := []struct {
		name string
		text string
		env  []string
		want string
	}{
		{
			name: "redacts long values by key",
			text: "connect postgres://dockyrd:s3cretpass@db failed; secret=s3cretpass",
			env:  []string{"DATABASE_URL=postgres://dockyrd:s3cretpass@db", "BETTER_AUTH_SECRET=s3cretpass"},
			want: "connect [redacted:DATABASE_URL] failed; secret=[redacted:BETTER_AUTH_SECRET]",
		},
		{
			name: "short values are left alone",
			text: "mode=true port=3000",
			env:  []string{"NODE_ENV=true", "PORT=3000"},
			want: "mode=true port=3000",
		},
		{
			name: "entries without equals are ignored",
			text: "plain text",
			env:  []string{"BROKEN"},
			want: "plain text",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := scrubEnvValues(tt.text, tt.env); got != tt.want {
				t.Fatalf("scrubEnvValues() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestTailText(t *testing.T) {
	short := "one\ntwo"
	if got := tailText(short, 100); got != short {
		t.Fatalf("tailText short = %q, want unchanged", got)
	}

	long := strings.Repeat("x", 50) + "\nlast line one\nlast line two"
	got := tailText(long, 30)
	if len(got) > 30 {
		t.Fatalf("tailText returned %d bytes, want <= 30", len(got))
	}
	if !strings.HasSuffix(got, "last line two") {
		t.Fatalf("tailText = %q, want the final line kept", got)
	}
	if strings.Contains(got, "xxxx") {
		t.Fatalf("tailText = %q, want cut at a line boundary", got)
	}
}
