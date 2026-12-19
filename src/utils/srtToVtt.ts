/**
 * Converts SubRip (.srt) text into WebVTT (.vtt) format for HTML5 <track>.
 */
export function srtToVtt(srtContent: string): string {
  const normalized = srtContent
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  // Convert comma decimal separators in timestamps (00:01:23,456 -> 00:01:23.456)
  const withVttTimestamps = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2'
  );

  return `WEBVTT\n\n${withVttTimestamps}\n`;
}
