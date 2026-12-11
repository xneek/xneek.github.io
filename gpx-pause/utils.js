function distinctColorByIndex(index, saturation = 70, lightness = 50) {
  const hue = Math.round((index * 137.508) % 360);
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}