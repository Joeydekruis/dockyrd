package docker

import (
	"errors"
	"testing"
)

func TestDescribeHealthAttempt(t *testing.T) {
	tests := []struct {
		name   string
		status int
		err    error
		noIP   bool
		want   string
	}{
		{name: "no ip", noIP: true, want: "container has no IP address"},
		{name: "probe error", err: errors.New("connection refused"), want: "last probe error: connection refused"},
		{name: "server error", status: 500, want: "last probe returned HTTP 500"},
		{name: "nothing probed", want: "no probe completed"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := describeHealthAttempt(tt.status, tt.err, tt.noIP); got != tt.want {
				t.Fatalf("describeHealthAttempt() = %q, want %q", got, tt.want)
			}
		})
	}
}
