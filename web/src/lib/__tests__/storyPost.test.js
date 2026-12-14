import {it,expect} from 'vitest';
import {storyPost} from '../storyPost.js';
import {renderArticle} from '../../../server/public-insights.mjs';
import {existsSync} from 'node:fs';

const story = {id:'15396a3b-add1-4d8c-b8a1-d1dbf695d481',topic:'strength',title:'Muscle memory',summary:'Study details.',source_url:'https://nih.gov/'};

it('keeps the post, the social metadata and the full briefing together',()=>{
  const post = storyPost(story);
  const html = renderArticle(story);
  expect(post.caption).toBe([post.headline,post.teaser,post.url].join('\n\n'));
  expect(html).toContain('property="og:title" content="'+post.headline+'"');
  expect(html).toContain('property="og:description" content="'+post.teaser+'"');
  expect(html).toContain('src="'+post.image+'"');
  expect(html).toContain(story.summary);
  const jpg = post.image.replace('/scenes/','/post-images/').replace('.webp','.jpg');
  expect(html).toContain('property="og:image" content="https://www.gym-iq.co.za'+jpg+'"');
  expect(existsSync('public'+jpg)).toBe(true);
});

it('uses a complete opening sentence for new stories and avoids cut-off text',()=>{
  const future = {...story,id:'00000000-0000-0000-0000-000000000000'};
  expect(storyPost({...future,summary:'First sentence. Second sentence.'}).teaser).toBe('First sentence.');
  expect(storyPost({...future,summary:'incomplete '.repeat(45)}).teaser).not.toContain('incomplete');
});
