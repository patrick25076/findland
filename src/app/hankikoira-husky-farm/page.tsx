import type { Metadata } from "next";
import {
  HUSKY_BOOKING,
  HUSKY_CANCELLATION,
  HUSKY_HOURS,
  HUSKY_NAME,
  HUSKY_OFFERS,
  HUSKY_PATH,
  HUSKY_PAYMENT,
  HUSKY_WHERE,
} from "@/demo-husky/farm";
import "./farm.css";

export const metadata: Metadata = {
  title: `${HUSKY_NAME}, Rovaniemi: husky safaris and kennel visits`,
  description:
    "A small family husky farm in Sinettä, 25 km from Rovaniemi. Husky safaris of 2 hours and half a day, and kennel visits. Book by phone or with the form on the page.",
};

export default function HankikoiraHuskyFarm() {
  return (
    <main className="hk">
      <header className="hk-hero">
        <div className="hk-in">
        <p className="hk-kicker">Sinettä, Rovaniemi, Lapland</p>
        <h1>{HUSKY_NAME}</h1>
        <p className="hk-lead">
          A family husky farm with 46 Alaskan huskies. You drive your own sled through quiet forest and over
          frozen lakes, two people to a sled, with a guide in front.
        </p>
        <a className="hk-jump" href="#book">
          Ask for a booking
        </a>
        </div>
        <svg viewBox="0 0 1200 170" preserveAspectRatio="none" aria-hidden="true">
          <path
            fill="#0d1a2e"
            d="M0 120 60 96l30 22 50-58 44 60 36-30 50 34 60-72 52 70 40-26 58 30 46-66 50 64 44-22 60 28 52-70 48 68 40-30 56 34 50-60 46 58 38-24 60 30 50-66 30 46v98H0z"
          />
          <path fill="#05070c" d="M0 150c200-26 420-30 640-14s400 10 560-12v46H0z" />
        </svg>
      </header>

      <div className="hk-body">
        <div>
          <section>
            <h2>Safaris and prices</h2>
            <table>
              <tbody>
                {HUSKY_OFFERS.map((o) => (
                  <tr key={o.name}>
                    <td>{o.name}</td>
                    <td>{o.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hk-soft" style={{ marginTop: 12 }}>
              Prices include thermal overalls, boots, mittens and hot berry juice. Children from 4 years ride in
              the sled with an adult. Groups of up to 8.
            </p>
          </section>

          <section>
            <h2>Opening hours</h2>
            <p>{HUSKY_HOURS}.</p>
            <p className="hk-soft">Safaris start at 9:00, 11:30 and 14:00. Kennel visits on the hour.</p>
          </section>

          <section>
            <h2>Where we are</h2>
            <p>{HUSKY_WHERE}.</p>
            <p className="hk-soft">Free parking at the farm. Pick-up from hotels in Rovaniemi on request.</p>
          </section>

          <section>
            <h2>Payment and cancellation</h2>
            <p>{HUSKY_PAYMENT}</p>
            <p>{HUSKY_CANCELLATION}</p>
          </section>
        </div>

        <section className="hk-card" id="book">
          <h2>Ask for a booking</h2>
          <p className="hk-soft">{HUSKY_BOOKING}</p>
          <form method="post" action={`${HUSKY_PATH}/received`}>
            <label>
              Your name
              <input type="text" name="fullName" required maxLength={200} />
            </label>
            <label>
              Phone or email
              <input type="text" name="contact" maxLength={200} />
            </label>
            <label>
              Which tour
              <input type="text" name="service" maxLength={500} />
            </label>
            <div className="hk-row">
              <label>
                Date
                <input type="date" name="visitDate" required />
              </label>
              <label>
                Time
                <input type="time" name="visitTime" required />
              </label>
              <label>
                People
                <input type="number" name="people" min={1} max={8} required />
              </label>
            </div>
            <label>
              Message
              <textarea name="details" rows={4} maxLength={4000} />
            </label>
            <button type="submit">Send booking request</button>
          </form>
        </section>
      </div>

      <p className="hk-foot">
        {HUSKY_NAME} is run by the Findland team for demonstrations. It is not a real company.
      </p>
    </main>
  );
}
