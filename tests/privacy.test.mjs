import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublicRide } from "../scripts/public-ride.mjs";

test("only explicitly public outdoor rides reach stream requests and logging", () => {
  const ride = { type: "Ride", visibility: "everyone" };
  assert.ok(isPublicRide(ride));
  for (const override of [
    { visibility: "followers_only" }, { visibility: "only_me" },
    { visibility: undefined }, { private: true }, { trainer: true },
    { sport_type: "VirtualRide" }, { type: "Run" },
  ]) assert.equal(isPublicRide({ ...ride, ...override }), false);
});
