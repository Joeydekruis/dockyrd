package deploy

import (
	"context"
	"sort"
	"strings"
)

const (
	// startupLogLines is how many trailing container log lines are read after a failed health check.
	startupLogLines = "60"
	// startupLogMaxBytes caps the text recorded on the deploy event.
	startupLogMaxBytes = 4000
	// minRedactLen skips very short env values so common words are not replaced everywhere.
	minRedactLen = 6
)

// recordAppStartupLogs keeps the app's last output before a failed health check, with env
// values scrubbed, so the reason shows up in the panel and the journal instead of only
// "health check timed out". Must run before the container is removed.
func (rt *Runtime) recordAppStartupLogs(ctx context.Context, serviceID, deploymentID, containerID string, env []string) {
	raw, err := rt.Docker.ContainerLogs(ctx, containerID, startupLogLines)
	if err != nil {
		if rt.Log != nil {
			rt.Log.Warn("read app logs after failed health check", "deployment", deploymentID, "err", err)
		}
		return
	}
	text := tailText(scrubEnvValues(raw, env), startupLogMaxBytes)
	if strings.TrimSpace(text) == "" {
		text = "(the app printed nothing before the health check failed)"
	}
	if rt.Log != nil {
		rt.Log.Warn("app output before failed health check", "deployment", deploymentID, "output", text)
	}
	rt.recordDeployEvent(ctx, serviceID, deploymentID, "error", "App output before health check failed", text)
}

// scrubEnvValues replaces every env value (KEY=VALUE entries) found in text with a
// [redacted:KEY] marker. Longer values are replaced first so overlapping values are fully masked.
func scrubEnvValues(text string, env []string) string {
	type secret struct{ key, value string }
	var secrets []secret
	for _, entry := range env {
		key, value, ok := strings.Cut(entry, "=")
		if !ok || len(value) < minRedactLen {
			continue
		}
		secrets = append(secrets, secret{key: key, value: value})
	}
	sort.SliceStable(secrets, func(i, j int) bool {
		return len(secrets[i].value) > len(secrets[j].value)
	})
	for _, s := range secrets {
		text = strings.ReplaceAll(text, s.value, "[redacted:"+s.key+"]")
	}
	return text
}

// tailText returns the last max bytes of s, starting at a line boundary when possible.
func tailText(s string, max int) string {
	if len(s) <= max {
		return s
	}
	s = s[len(s)-max:]
	if i := strings.IndexByte(s, '\n'); i >= 0 {
		s = s[i+1:]
	}
	return s
}
