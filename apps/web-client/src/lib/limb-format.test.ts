import test from "node:test";
import assert from "node:assert/strict";
import {
  doesOwnWindowWrapNextSunrise,
  doesWindowStraddleNextSunrise,
  formatHoursHHMM,
  formatLimbPrimaryLabel,
  limbDurationGhati,
  partitionOwnEvents,
  subtractGhatiStrings,
} from "./limb-format.ts";

test("limbDurationGhati calculates 2nd+ events from previous event end rather than sunrise", () => {
  // 2027-04-18 Rajahmundry Nakshatra: Purva Phalguni 0.52 gh, Uttara Phalguni 58.45 gh from sunrise -> 57.53 gh duration
  const nakshatras = [
    { ghati: "0.52" },
    { ghati: "58.45" },
    { ghati: null },
  ];
  assert.equal(limbDurationGhati(nakshatras, 0), "0.52");
  assert.equal(limbDurationGhati(nakshatras, 1), "57.53");
  assert.equal(limbDurationGhati(nakshatras, 2), null);

  // 2027-04-01 Karana: Vanija 14.00 gh, Vishti 47.02 gh from sunrise -> 33.02 gh duration
  const karanas = [{ ghati: "14.00" }, { ghati: "47.02" }, { ghati: null }];
  assert.equal(limbDurationGhati(karanas, 0), "14.00");
  assert.equal(limbDurationGhati(karanas, 1), "33.02");
});

test("subtractGhatiStrings handles hyphen/dot formats and negative guard", () => {
  assert.equal(subtractGhatiStrings("58.45.44", "0.52.29"), "57.53");
  assert.equal(subtractGhatiStrings("29-30", "10-15"), "19.15");
  assert.equal(subtractGhatiStrings("5.00", "10.00"), "5.00");
  assert.equal(subtractGhatiStrings(null, "1.00"), null);
});

test("formatLimbPrimaryLabel distinguishes full-day ahoratram from open-ended continuation", () => {
  // True full-day ahoratram (e.g. Apr 24 Chavithi) -> పూర్తి / Full
  assert.equal(formatLimbPrimaryLabel({ primary: null, isAhoratram: true, te: true }), "పూర్తి");
  assert.equal(formatLimbPrimaryLabel({ primary: null, isAhoratram: true, te: false }), "Full");

  // Open-ended trailing next-day limb (e.g. Apr 7 Vidiya, Apr 1 Ekadashi) -> empty (render name only)
  assert.equal(formatLimbPrimaryLabel({ primary: null, isAhoratram: false, te: true }), "");
  assert.equal(formatLimbPrimaryLabel({ primary: "", isAhoratram: false, te: false }), "");

  // Normal ending limb preserves its formatted value
  assert.equal(formatLimbPrimaryLabel({ primary: "తె 4.29", isAhoratram: false, te: true }), "తె 4.29");
});

test("partitionOwnEvents excludes isShesha from own events and preserves chronological order", () => {
  // 2027-04-10: 04:40-06:11 is yesterday's Shesha, 13:50-15:22 is today's Amritam
  const apr10 = [
    { type: "varjyam", startTime: "04:40", endTime: "06:11", isShesha: true },
    { type: "amrita", startTime: "13:50", endTime: "15:22", isShesha: false },
  ];
  const p10 = partitionOwnEvents(apr10);
  assert.equal(p10.sheshaEvents.length, 1);
  assert.equal(p10.ownEvents.length, 1);
  assert.equal(p10.ownEvents[0]?.type, "amrita");

  // 2027-04-11: V1 -> A1 -> V2 -> A2 preserved in chronological order
  const apr11 = [
    { type: "varjyam", startTime: "07:18", endTime: "08:49", isShesha: false },
    { type: "amrita", startTime: "11:52", endTime: "13:23", isShesha: false },
    { type: "varjyam", startTime: "20:11", endTime: "21:42", isShesha: false },
    { type: "amrita", startTime: "05:15", endTime: "06:46", isShesha: false },
  ];
  const p11 = partitionOwnEvents(apr11);
  assert.equal(p11.sheshaEvents.length, 0);
  assert.deepEqual(
    p11.ownEvents.map((e) => e.type),
    ["varjyam", "amrita", "varjyam", "amrita"],
  );
});

test("formatHoursHHMM converts decimal hours with minute rollover cleanly", () => {
  assert.equal(formatHoursHHMM(12.3911), "12:23");
  assert.equal(formatHoursHHMM(11.999), "12:00");
  assert.equal(formatHoursHHMM(undefined), undefined);
});

test("sunrise window helpers prevent false Saturday-to-Sunday shesha carry-over", () => {
  const m = (hh: number, mm: number) => hh * 60 + mm;

  // 2027-06-26 Saturday Durmuhurtam 05:31-07:17 (sunrise 05:31) vs 2027-06-27 Sunday sunrise 05:32
  assert.equal(
    doesWindowStraddleNextSunrise(m(5, 31), m(7, 17), m(5, 31), m(5, 32)),
    false,
  );
  // Own-day check even with 1-minute sunrise rounding jitter (start 05:31, sunrise 05:32)
  assert.equal(
    doesOwnWindowWrapNextSunrise(m(5, 31), m(7, 17), m(5, 32)),
    false,
  );
  assert.equal(
    doesWindowStraddleNextSunrise(m(5, 31), m(7, 17), m(5, 32), m(5, 33)),
    false,
  );

  // Real straddling windows:
  // 2027-04-09 Varjyam 04:40-06:11 (prevSr 05:52 -> todaySr 05:51)
  assert.equal(
    doesOwnWindowWrapNextSunrise(m(4, 40), m(6, 11), m(5, 52)),
    true,
  );
  assert.equal(
    doesWindowStraddleNextSunrise(m(4, 40), m(6, 11), m(5, 52), m(5, 51)),
    true,
  );
  // 2027-04-11 Amritam 05:15-06:46 (prevSr 05:51 -> todaySr 05:50)
  assert.equal(
    doesWindowStraddleNextSunrise(m(5, 15), m(6, 46), m(5, 51), m(5, 50)),
    true,
  );
});
