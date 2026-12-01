import { isAllowedRemoteAudioUrl, sanitizeCacheKey } from "../../../src/engine/audio";

describe("SuraytAudioManager security helpers", () => {
  describe("isAllowedRemoteAudioUrl", () => {
    it("allows HTTPS URLs on textbook.surayt.com", () => {
      expect(isAllowedRemoteAudioUrl("https://textbook.surayt.com/files/14260.mp3")).toBe(true);
    });

    it("rejects cleartext HTTP, arbitrary hosts, userinfo, and non-URLs", () => {
      expect(isAllowedRemoteAudioUrl("http://textbook.surayt.com/files/14260.mp3")).toBe(false);
      expect(isAllowedRemoteAudioUrl("https://evil.example/files/14260.mp3")).toBe(false);
      expect(isAllowedRemoteAudioUrl("https://textbook.surayt.com.evil.example/a.mp3")).toBe(false);
      expect(isAllowedRemoteAudioUrl("https://user:pass@textbook.surayt.com/files/1.mp3")).toBe(
        false
      );
      expect(isAllowedRemoteAudioUrl("javascript:alert(1)")).toBe(false);
      expect(isAllowedRemoteAudioUrl("")).toBe(false);
    });
  });

  describe("sanitizeCacheKey", () => {
    it("accepts alphanumeric, dash, and underscore keys", () => {
      expect(sanitizeCacheKey("word_123-alt")).toBe("word_123-alt");
    });

    it("rejects path traversal, slashes, backslashes, and empty keys", () => {
      expect(sanitizeCacheKey("../escape")).toBeNull();
      expect(sanitizeCacheKey("sub/dir")).toBeNull();
      expect(sanitizeCacheKey("sub\\dir")).toBeNull();
      expect(sanitizeCacheKey("a.mp3")).toBeNull();
      expect(sanitizeCacheKey("")).toBeNull();
    });
  });
});
