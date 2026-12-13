"use client";

import { useStore } from "@/lib/store-config";
import { Signpost } from "./Signpost";

/** Find us: live map, address, directions, phone and opening hours, all from the store-config row. */
export function VisitUs() {
  const { store } = useStore();
  if (!store) return null;
  const hours = (store.opening_hours ?? "").split(/\r?\n/).filter(Boolean);
  const mapSrc = store.address
    ? `https://www.google.com/maps?q=${encodeURIComponent(store.address)}&z=16&output=embed`
    : null;

  return (
    <div className="visit" id="find-us">
      <div className="visit-info">
        <h2 className="section-title left">Find us</h2>
        <Signpost />
        {store.address ? (
          <address className="visit-address">
            <strong>{store.name}</strong>
            <br />
            {store.address.split(",").map((part, i) => (
              <span key={i}>
                {part.trim()}
                <br />
              </span>
            ))}
          </address>
        ) : null}
        {hours.length ? (
          <div className="hours">
            <h3>Opening hours</h3>
            <dl className="hours-list">
              {hours.map((line) => {
                const [days, ...rest] = line.split(":");
                return (
                  <div key={line}>
                    <dt>{rest.length ? days.trim() : ""}</dt>
                    <dd>{rest.length ? rest.join(":").trim() : line}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ) : null}
        <div className="row visit-actions">
          {store.map_url ? (
            <a className="btn" href={store.map_url} target="_blank" rel="noopener noreferrer">
              Get directions
            </a>
          ) : null}
          {store.phone ? (
            <a className="btn btn-outline" href={`tel:${store.phone.replace(/\s+/g, "")}`}>
              Call {store.phone}
            </a>
          ) : null}
        </div>
      </div>
      {mapSrc ? (
        <div className="visit-map">
          <iframe
            title={`Map showing ${store.name}`}
            src={mapSrc}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      ) : null}
    </div>
  );
}
