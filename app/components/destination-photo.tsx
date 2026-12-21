"use client";

import { useEffect, useRef, useState } from "react";

type PhotoCredit = { name: string; profileUrl: string; unsplashUrl: string; provider: "Unsplash" };

type PhotoResult = { image: string | null; source: string | null; credit?: PhotoCredit | null };

type DestinationPhotoProps = {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  fallbackImage?: string;
};

export default function DestinationPhoto({ city, country, latitude, longitude, fallbackImage }: DestinationPhotoProps) {
  const sentinel = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [photo, setPhoto] = useState<PhotoResult | null>(null);

  // Only look up a photo once the card is near the viewport, so a long results list
  // doesn't fire one API search per country on page load.
  useEffect(() => {
    const element = sentinel.current;
    if (!element || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "300px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const params = new URLSearchParams({ city, country, lat: String(latitude), lon: String(longitude), v: "4" });
    fetch(`/api/destination-image?${params}`)
      .then((response) => response.json())
      .then((data: PhotoResult) => { if (active) setPhoto(data); })
      .catch(() => { if (active) setPhoto({ image: null, source: null }); });
    return () => { active = false; };
  }, [visible, city, country, latitude, longitude]);

  return (
    <>
      <span ref={sentinel} aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
      {photo?.image || fallbackImage ? <img className="destination-photo-image" src={photo?.image ?? `https://images.unsplash.com/${fallbackImage}?auto=format&fit=crop&w=1100&q=85`} alt={`Scenery in ${country}`} /> : null}
      {photo?.credit ? (
        <span className="photo-credit">
          Photo by <a href={photo.credit.profileUrl} target="_blank" rel="noreferrer">{photo.credit.name}</a> on <a href={photo.credit.unsplashUrl} target="_blank" rel="noreferrer">{photo.credit.provider}</a>
        </span>
      ) : photo?.source ? <a className="photo-credit" href={photo.source} target="_blank" rel="noreferrer" aria-label={`Photo source for ${city}, ${country}`}>Photo source ↗</a> : null}
    </>
  );
}
