// A refresh token may still have activity:read_all. Treat missing or
// contradictory privacy metadata as non-public, even on a narrower grant.
export function isPublicRide(activity) {
  return activity.visibility === "everyone" &&
    activity.private !== true &&
    (activity.type === "Ride" ||
      ["Ride", "GravelRide", "MountainBikeRide"].includes(activity.sport_type)) &&
    activity.sport_type !== "VirtualRide" &&
    !activity.trainer;
}
