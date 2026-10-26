/**
 * Weekly active users and key feature use per customer account, for the 12 weeks of Q3 (weeks
 * start on Monday). Bluefin's export stops after the week of 25 August.
 */
import type { SourceMeta, UsageWeek } from "../types";

export const META: SourceMeta = { id: "product_usage", title: "Product usage", system: "Product analytics", owner: "CS Ops (Ines Iqbal)", updated: "2025-09-22", icon: "📈" };

export const WEEKS = ["2025-07-07", "2025-07-14", "2025-07-21", "2025-07-28", "2025-08-04", "2025-08-11", "2025-08-18", "2025-08-25", "2025-09-01", "2025-09-08", "2025-09-15", "2025-09-22"];

/** Weekly active users, one number per week above. */
const WAU: Record<string, number[]> = {
  "acc-orbitline": [820, 834, 829, 841, 850, 846, 858, 862, 870, 868, 875, 880],
  "acc-meridian": [610, 604, 598, 601, 590, 586, 580, 574, 566, 560, 556, 552],
  "acc-tessaro": [1400, 1412, 1405, 1418, 1420, 1431, 1428, 1440, 1446, 1452, 1450, 1461],
  "acc-sundara": [930, 945, 952, 960, 958, 971, 980, 984, 990, 1002, 1008, 1015],
  "acc-bluefin": [460, 455, 462, 458, 451, 449, 452, 447],
  "acc-alder": [700, 702, 699, 705, 712, 715, 718, 716, 722, 725, 728, 731],
  "acc-halcyon": [1210, 1222, 1219, 1230, 1236, 1240, 1238, 1245, 1251, 1249, 1256, 1262],
  "acc-halcyon-online": [340, 338, 345, 349, 352, 351, 355, 358, 361, 360, 364, 366],
  "acc-juniper": [505, 498, 510, 502, 506, 500, 470, 432, 401, 365, 338, 310],
  "acc-nimbus": [280, 284, 281, 286, 290, 288, 291, 294, 296, 299, 301, 303],
  "acc-lumen": [520, 518, 524, 530, 528, 533, 541, 545, 566, 582, 594, 610],
};

export const USAGE: UsageWeek[] = Object.entries(WAU).flatMap(([accountId, series]) =>
  series.map((wau, k) => ({
    accountId, week: WEEKS[k], wau,
    sso: Math.round(wau * 4.2), mfa: Math.round(wau * 0.62), accessReviews: Math.round(wau / 40),
  })),
);
