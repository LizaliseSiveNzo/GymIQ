import {describe,it,expect} from 'vitest';
import {liveUsageCounts} from '../liveUsage.js';

describe('Live usage reporting',()=>{
 it('reports the full context and audio billed for each completed turn',()=>{
  expect(liveUsageCounts({promptTokenCount:110,promptTokensDetails:[{modality:'TEXT',tokenCount:10},{modality:'AUDIO',tokenCount:100}],responseTokenCount:20,responseTokensDetails:[{modality:'AUDIO',tokenCount:20}],thoughtsTokenCount:3})).toEqual({counts:{input_text:10,input_audio:100,input_video:0,output_text:3,output_audio:20},incomplete:false});
 });
 it('marks missing or unclassified usage as incomplete rather than inventing a cost',()=>{
  expect(liveUsageCounts({promptTokenCount:20,promptTokensDetails:[{modality:'TEXT',tokenCount:5}],responseTokenCount:10})).toEqual({counts:{input_text:5,input_audio:0,input_video:0,output_text:0,output_audio:0},incomplete:true});
  expect(liveUsageCounts(null)).toBeNull();
 });
});

