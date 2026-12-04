import { describe, expect, it } from "vitest";
import { LANDING_HUBS, SUBSEA_CABLES, getCableById, getHubById } from "../catalog";
import { TRANSLATIONS } from "../../i18n/translations";

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("Subsea Catalog Topology & Bilingual EN/VI Integrity", () => {
  it("contains all 8 required global landing hubs", () => {
    const ids = LANDING_HUBS.map((h) => h.id);
    expect(ids).toEqual(["NY", "CRW", "MRS", "SUZ", "BOM", "SGP", "TYO", "LAX"]);
  });

  it("connects every subsea cable to valid landing hub endpoints", () => {
    for (const cable of SUBSEA_CABLES) {
      expect(getHubById(cable.fromHubId)).toBeDefined();
      expect(getHubById(cable.toHubId)).toBeDefined();
      expect(cable.waypoints.length).toBeGreaterThanOrEqual(4);
      expect(cable.lengthKm).toBeGreaterThan(1000);
    }
  });

  it("covers all 4 strategic macro corridors", () => {
    const corridors = new Set(SUBSEA_CABLES.map((c) => c.corridor));
    expect(corridors.has("TRANS_ATLANTIC")).toBe(true);
    expect(corridors.has("RED_SEA_BAB_EL_MANDEB")).toBe(true);
    expect(corridors.has("CAPE_OF_GOOD_HOPE")).toBe(true);
    expect(corridors.has("TRANS_PACIFIC")).toBe(true);
  });

  it("supports case-insensitive lookup for hubs and cables", () => {
    expect(getHubById("mrs")?.id).toBe("MRS");
    expect(getCableById("cable-redsea-bab")?.id).toBe("CABLE-REDSEA-BAB");
  });

  it("provides full structural parity between EN and VI translations with zero UI emojis", () => {
    const enJson = JSON.stringify(TRANSLATIONS.en);
    const viJson = JSON.stringify(TRANSLATIONS.vi);

    expect(EMOJI_REGEX.test(enJson)).toBe(false);
    expect(EMOJI_REGEX.test(viJson)).toBe(false);
    expect(Object.keys(TRANSLATIONS.en)).toEqual(Object.keys(TRANSLATIONS.vi));
    expect(Object.keys(TRANSLATIONS.en.navTabs)).toEqual(Object.keys(TRANSLATIONS.vi.navTabs));
    expect(Object.keys(TRANSLATIONS.en.corridors)).toEqual(Object.keys(TRANSLATIONS.vi.corridors));
    expect(Object.keys(TRANSLATIONS.en.faultTypes)).toEqual(Object.keys(TRANSLATIONS.vi.faultTypes));
  });

  it("preserves Vietnamese localized labels distinct from English", () => {
    expect(TRANSLATIONS.vi.navTabs.globe).not.toBe(TRANSLATIONS.en.navTabs.globe);
    expect(TRANSLATIONS.vi.navTabs.budget).not.toBe(TRANSLATIONS.en.navTabs.budget);
    expect(TRANSLATIONS.vi.navTabs.reroute).not.toBe(TRANSLATIONS.en.navTabs.reroute);
    expect(TRANSLATIONS.vi.navTabs.otdr).not.toBe(TRANSLATIONS.en.navTabs.otdr);
  });
});
