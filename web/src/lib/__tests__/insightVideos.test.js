import {describe, expect, it} from 'vitest';
import {youtubeVideoId, extractInsightVideos} from '../../../../supabase/functions/_shared/insightVideos.js';
describe('Insight video results', () => {
  it('accepts actual YouTube video links and strips tracking parameters', () => {
    expect(youtubeVideoId('https://www.youtube.com/watch?v=JO7D6GJ98wY&t=5')).toBe('JO7D6GJ98wY');
    expect(youtubeVideoId('https://youtu.be/JO7D6GJ98wY')).toBe('JO7D6GJ98wY');
  });
  it('rejects deceptive, non-video, insecure and malformed links', () => {
    for (const url of ['https://youtube.com.evil.example/watch?v=JO7D6GJ98wY', 'https://youtube.com/results?search_query=squat', 'http://youtube.com/watch?v=JO7D6GJ98wY', 'https://youtube.com/watch?v=bad']) expect(youtubeVideoId(url)).toBeNull();
  });
  it('deduplicates results and ignores missing titles', () => {
    expect(extractInsightVideos([{url:'https://youtu.be/JO7D6GJ98wY', title:'Squat'}, {url:'https://www.youtube.com/watch?v=JO7D6GJ98wY',title:'Duplicate'}, {url:'https://youtu.be/9KzZD_n2r64',title:''}])).toEqual([{id:'JO7D6GJ98wY',title:'Squat'}]);
  });
});
