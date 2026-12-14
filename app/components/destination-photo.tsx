"use client";

import { useEffect, useState } from "react";

type DestinationPhotoProps = {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
};

export default function DestinationPhoto({ city, country, latitude, longitude }: DestinationPhotoProps) {
  const [photo, setPhoto] = useState<{ image: string | null; source: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ city, country, lat: String(latitude), lon: String(longitude) });
    fetch(`/api/destination-image?${params}`)
      .then((response) => response.json())
      .then((data: { image: string | null; source: string | null }) => { if (active) setPhoto(data); })
      .catch(() => { if (active) setPhoto({ image: null, source: null }); });
    return () => { active = false; };
  }, [city, country, latitude, longitude]);

  return (
    <>
      {photo?.image ? <img className="destination-photo-image" src={photo.image} alt={`${city}, ${country}`} /> : null}
      {photo?.source ? <a className="photo-credit" href={photo.source} target="_blank" rel="noreferrer" aria-label={`Photo source for ${city}, ${country}`}>Photo source ↗</a> : null}
    </>
  );
}
