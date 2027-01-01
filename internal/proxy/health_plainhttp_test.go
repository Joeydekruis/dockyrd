package proxy

import "testing"

// Go's net/http answers a plaintext request to a TLS listener with this
// response; it must NOT be classified as "plain HTTP on :443" or the edge
// repair loop recreates dy-proxy forever on a perfectly healthy edge.
func TestClassifyPlainHTTP443GoFingerprint(t *testing.T) {
	goFingerprint := []byte("HTTP/1.0 400 Bad Request\r\n" +
		"Content-Type: text/plain; charset=utf-8\r\n" +
		"X-Content-Type-Options: nosniff\r\n\r\n" +
		"Client sent an HTTP request to an HTTPS server.\n")
	if classifyPlainHTTP443(goFingerprint) {
		t.Fatal("Go's TLS-listener fingerprint must not be classified as plain HTTP")
	}
}

func TestClassifyPlainHTTP443PlainServer(t *testing.T) {
	plain := []byte("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\nhello")
	if !classifyPlainHTTP443(plain) {
		t.Fatal("a real plain-HTTP response must be classified as plain HTTP")
	}
}

func TestClassifyPlainHTTP443Garbage(t *testing.T) {
	if classifyPlainHTTP443(nil) {
		t.Fatal("empty read must not be classified as plain HTTP")
	}
	if classifyPlainHTTP443([]byte("\x16\x03\x01\x00a")) {
		t.Fatal("TLS bytes must not be classified as plain HTTP")
	}
}
