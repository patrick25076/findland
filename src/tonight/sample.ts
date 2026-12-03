// Fixed sample for work without a network (TONIGHT_FAKE=1). Every block is marked `sample`, and the
// strip shows that word next to it. Times are built around the moment of the call.
const at = (hours: number) => new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000 + hours * 3_600_000).toISOString();

const common = { fetchedAt: at(0), sample: true };

export const SAMPLE = {
  get trains() {
    return {
      ...common,
      source: "Sample (not live)",
      sourceUrl: "https://rata.digitraffic.fi/api/v1/live-trains/station/ROI",
      licence: "sample",
      arrivals: [
        { train: "IC 23", scheduled: at(2), estimate: at(2), lateMinutes: 0, cancelled: false },
        { train: "IC 25", scheduled: at(6), cancelled: false },
      ],
    };
  },
  get sky() {
    return {
      ...common,
      source: "Sample (not live)",
      sourceUrl: "https://opendata.fmi.fi/wfs",
      licence: "sample",
      hours: Array.from({ length: 48 }, (_, i) => ({ at: at(i), cloud: 10, temp: -6 })),
    };
  },
  get kp() {
    return {
      ...common,
      source: "Sample (not live)",
      sourceUrl: "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json",
      licence: "sample",
      steps: Array.from({ length: 16 }, (_, i) => ({ at: at(i * 3), kp: 4.33 })),
    };
  },
  get rindex() {
    return {
      ...common,
      source: "Sample (not live)",
      sourceUrl: "https://space.fmi.fi/MIRACLE/RWC/data/r_index_latest_fi.json",
      licence: "sample",
      station: "Ranua",
      km: 73,
      measuredAt: at(0),
      r: 30,
      lower: 70,
      upper: 250,
    };
  },
};
