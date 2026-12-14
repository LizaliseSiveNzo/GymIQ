import {storyImage} from './insightScenes.js';

// Editorial introductions for the launch briefings. Keep the original title and evidence in the reader.
const intros = {
  'f78003f3-d08a-4ab8-8670-9a0b670546f1':['Can a DNA test spot athletic talent?', 'Researchers reviewed 204 studies. Only two genetic signals linked to athlete status held up across studies.'],
  '1da2826b-133b-47e5-9358-a7fce770a71f':['Can extra protein protect muscle on fasting days?', 'A 28-day trial followed 61 older men to see whether protein or leucine made a difference during alternate-day fasting.'],
  '728b4336-2762-47af-8366-543264d71f55':['How do your cells bounce back as you age?', 'One review asks whether the ability of mitochondria to repair and adapt could help explain how we age.'],
  '15396a3b-add1-4d8c-b8a1-d1dbf695d481':['Do your muscles remember your last workout?', 'Even after a break, muscle cells may carry molecular traces of past training. A review explores what happens when you start again.'],
  '1dda7dbd-8977-4541-b78f-bf7e16e79306':['What do your muscles tell your bones?', 'Tiny packets travel between muscle and bone. Researchers are studying how the messages inside them change with age.'],
  'db231d93-8b73-4b30-88b4-eb750fea6ea9':['Who cleans up inside your cells?', 'Cells have ways to remove damaged mitochondria. A review explores how this cleanup process might relate to ageing.'],
  'aa62e2f5-3eb9-4ae8-a88c-92792444f18f':['What can a pair of walking poles do for grip strength?', 'In a 12-week study of 100 postmenopausal women, both Nordic walking groups improved their grip. How much did diet matter?'],
};

export function storyPost(story) {
  const summary = String(story.summary || '').trim();
  const first = summary.match(/^.{1,160}?[.!?](?=\s|$)/u)?.[0];
  const [headline, teaser] = intros[story.id] || [
    story.title, first || (summary.length <= 160 && summary) ||
    'What did the researchers find, and where does the evidence stop? Read the ' + story.topic + ' briefing from GymIQ.',
  ];
  const url = 'https://www.gym-iq.co.za/insights/' + story.id;
  return {headline, teaser, url, image:storyImage(story), caption:[headline, teaser, url].join('\n\n')};
}
