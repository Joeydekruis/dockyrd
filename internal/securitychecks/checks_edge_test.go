package securitychecks

import (
	"context"
	"testing"
	"time"
)

func TestCheckEdgeACMEDockerUnavailable(t *testing.T) {
	r := checkEdgeACME(context.Background(), Deps{}, time.Now().Unix())
	if r.Status != StatusWarn {
		t.Fatalf("status=%s detail=%s, want warn", r.Status, r.Detail)
	}
}
