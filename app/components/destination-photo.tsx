"use client";

import { useEffect, useState } from "react";

type DestinationPhotoProps = {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  fallbackImage?: string;
};

export default function DestinationPhoto({ city, country, latitude, longitude, fallbackImage }: DestinationPhotoProps) {
  const [photo, setPhoto] = useState<{ image: string | null; source: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ city, country, lat: String(latitude), lon: String(longitude), v: "2" });
    fetch(`/api/destination-image?${params}`)
      .then((response) => response.json())
      .then((data: { image: string | null; source: string | null }) => { if (active) setPhoto(data); })
      .catch(() => { if (active) setPhoto({ image: null, source: null }); });
    return () => { active = false; };
  }, [city, country, latitude, longitude]);

  return (
    <>
      {photo?.image || fallbackImage ? <img className="destination-photo-image" src={photo?.image ?? `https://images.unsplash.com/${fallbackImage}?auto=format&fit=crop&w=1100&q=85`} alt={`Scenery in ${country}`} /> : null}
      {photo?.source ? <a className="photo-credit" href={photo.source} target="_blank" rel="noreferrer" aria-label={`Photo source for ${city}, ${country}`}>Photo source ↗</a> : null}
    </>
  );
}
