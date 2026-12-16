import { describe, expect, it } from "vite-plus/test";
import { isBlockedAddress, isBlockedHostname } from "./addresses";

describe("isBlockedAddress", () => {
  it.each([
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "10.255.255.255",
    "100.64.0.1",
    "100.100.100.100",
    "100.127.255.255",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "169.254.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.1",
    "192.0.2.10",
    "192.168.1.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "239.255.255.255",
    "240.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::2",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "::ffff:a9fe:a9fe",
    "::ffff:100.64.0.1",
    "0:0:0:0:0:ffff:192.168.0.1",
    "::127.0.0.1",
    "64:ff9b::7f00:1",
    "64:ff9b::a00:1",
    "64:ff9b:1::1",
    "100::1",
    "192.88.99.1",
    "192.175.48.1",
    "2001:10::1",
    "3fff::1",
    "5f00::1",
    "2001::1",
    "2001:db8::1",
    "2002:7f00:1::1",
    "2002:c0a8:101::1",
    "fc00::1",
    "fd00::1",
    "fd7a:115c:a1e0::1",
    "fd7a:115c:a1e0:ab12:4843:cd96:6263:1234",
    "fe80::1",
    "fe80::1%eth0",
    "febf::1",
    "fec0::1",
    "ff02::1",
    "ff00::",
    "not an address",
    "",
    "1.2.3",
    "1:2:3",
  ])("blocks %s", (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each([
    "1.1.1.1",
    "8.8.8.8",
    "93.184.216.34",
    "100.63.255.255",
    "100.128.0.1",
    "126.255.255.255",
    "128.0.0.1",
    "169.253.255.255",
    "169.255.0.1",
    "172.15.255.255",
    "172.32.0.1",
    "192.0.1.1",
    "192.167.255.255",
    "192.169.0.1",
    "198.17.255.255",
    "198.20.0.1",
    "223.255.255.255",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "2a00:1450:4001::200e",
    "::ffff:8.8.8.8",
    "::ffff:808:808",
    "64:ff9b::808:808",
    "2002:808:808::1",
    "fbff::1",
  ])("allows %s", (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });
});

describe("isBlockedHostname", () => {
  it.each(["localhost", "LOCALHOST", "localhost.", "app.localhost", "a.b.localhost.", ""])(
    "blocks %s",
    (name) => {
      expect(isBlockedHostname(name)).toBe(true);
    },
  );

  it.each(["example.com", "localhost.example.com", "notlocalhost"])("allows %s", (name) => {
    expect(isBlockedHostname(name)).toBe(false);
  });
});

describe("URL host forms normalise to blocked addresses", () => {
  it.each([
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0x7f.0.0.1/",
    "http://017700000001/",
    "http://0177.0.0.1/",
    "http://127.1/",
    "http://0/",
    "http://2852039166/",
    "http://[::ffff:127.0.0.1]/",
    "http://[0:0:0:0:0:0:0:1]/",
    "http://[::ffff:a9fe:a9fe]/",
  ])("%s", (raw) => {
    const hostname = new URL(raw).hostname.replace(/^\[|\]$/g, "");
    expect(isBlockedAddress(hostname)).toBe(true);
  });
});
