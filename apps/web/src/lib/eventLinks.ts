export function directions(lat: number, lng: number) {
  const point = encodeURIComponent(`${lat},${lng}`);
  return {
    apple: `https://maps.apple.com/?daddr=${point}`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${point}`,
    citymapper: `https://citymapper.com/directions?endcoord=${point}`,
  };
}

export function eventLinks(origin: string, slug: string) {
  const url = new URL(origin).origin + '/events/' + encodeURIComponent(slug);
  return { url, whatsapp: 'https://wa.me/?text=' + encodeURIComponent(url) };
}
