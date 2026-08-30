import { describe, expect, it } from "vitest";
import {
  extractIndexLinks,
  inferMake,
  releasesFromWikitext,
} from "../catalog/wiki";

describe("extractIndexLinks", () => {
  it("collects casting links, skipping namespaces and list pages", () => {
    const wikitext = `
{| class="wikitable"
|-
| [[Nissan Silvia (S13)]] || 2020
|-
| [[Twin Mill|Twin Mill I]] || 1969
|-
| [[File:Photo.jpg]] || [[Category:1969]]
|-
| [[List of 2020 Hot Wheels]] || [[Bone Shaker]]
|}`;
    const links = extractIndexLinks(wikitext);
    expect(links).toContain("Nissan Silvia (S13)");
    expect(links).toContain("Twin Mill");
    expect(links).toContain("Bone Shaker");
    expect(links).not.toContain("List of 2020 Hot Wheels");
    expect(links.some((l) => l.startsWith("File:"))).toBe(false);
    expect(links.some((l) => l.startsWith("Category:"))).toBe(false);
  });
});

describe("inferMake", () => {
  it("uses the curated list first, then name keywords", () => {
    expect(inferMake("Nissan Silvia (S13)")).toBe("Nissan");
    expect(inferMake("'55 Chevy Bel Air Gasser")).toBe("Chevrolet");
    expect(inferMake("Rockin' Santa Sled")).toBeNull();
  });
});

describe("releasesFromWikitext", () => {
  it("parses a wiki Versions table with photos", () => {
    const wikitext = `
{| class="wikitable"
|-
! Col # !! Year !! Series !! Color !! Photo
|-
| 211/250 || 2020 || [[HW: The '90s]] 6/10 || Blue || [[File:96 180SX blue.jpg|80px]]
|-
| — || 2021 || [[Car Culture]]: Modern Classics || White || [[File:180sx white.jpg]]
|}`;
    const releases = releasesFromWikitext(
      { name: "'96 Nissan 180SX Type X", make: "Nissan", category: "JDM" },
      wikitext,
    );
    expect(releases).toHaveLength(2);
    expect(releases[0].year).toBe(2020);
    expect(releases[0].mainline_number).toBe("211/250");
    expect(releases[0].series_number).toBe("6/10");
    expect(releases[0].colour).toBe("Blue");
    expect(releases[0].image_url).toContain("96%20180SX%20blue.jpg");
    expect(releases[1].premium).toBe(true);
    expect(releases[1].year).toBe(2021);
  });
});
