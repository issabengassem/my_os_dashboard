const schemas=require('./kie_schemas.json');
// Legacy picker IDs mapped to exact IDs from the official Kie request schemas.
const aliases={
 'qwen/image-2.1':'qwen2-1/text-to-image','openai/gpt-image-2.5':'gpt-image-2-5-flare-text-to-image',
 'grok/image-2.0':'grok-imagine-image-2-0/text-to-image','kie/qwen-image-3.0':'qwen3/text-to-image',
 'bytedance/seedream-5.0-pro':'seedream/5-pro-text-to-image','google/nano-banana-2-lite':'nano-banana-2-lite',
 'openai/gpt-image-2':'gpt-image-2-text-to-image','wan/wan-2.7-image':'wan/2-7-image','qwen/image-2.0':'qwen2/text-to-image',
 'google/nano-banana-2':'nano-banana-2','bytedance/seedream-5.0-lite':'seedream/5-lite-text-to-image','openai/gpt-image-1.5':'gpt-image/1.5-text-to-image',
 'bytedance/seedream-4.5':'seedream/4.5-text-to-image','qwen/z-image':'z-image','black-forest-labs/flux-2':'flux-2/pro-text-to-image',
 'google/nano-banana-pro':'nano-banana-pro','grok/imagine':'grok-imagine/text-to-image',
 'google/gemini-omni-1.1-flash':'google/gemini-omni-flash-1-1','wan/wan-3.0-video':'wan/3-0-video','wan/wan-3.0-video-prime':'wan/3-0-video-prime',
 'kling/kling-o3':'kling-3.0-omni/text-to-video','minimax/hailuo-03':'minimax-h3/text-to-video','pixverse/pixverse-v6':'pixverse-v6/text-to-video',
 'bytedance/seedance-2.5':'bytedance/seedance-2-5','bytedance/seedance-2.0-mini':'bytedance/seedance-2-mini',
 'alibaba/happyhorse-1.1':'happyhorse-1-1/text-to-video','kling/kling-3.0-turbo':'kling/v3-turbo-text-to-video',
 'grok/imagine-video-1.5':'grok-imagine-video-1-5-preview','google/gemini-omni':'gemini-omni-video','alibaba/happyhorse-1.0':'happyhorse/text-to-video',
 'wan/wan-2.7-video':'wan/2-7-text-to-video','bytedance/seedance-2.0':'bytedance/seedance-2','kling/kling-3.0':'kling-3.0/video',
 'wan/wan-2.6':'wan/2-6-text-to-video','kling/kling-2.6':'kling-2.6/text-to-video'
};
function buildInput(model,prompt,raw={}) {
 model=aliases[model]||model;
 const refs=raw.reference_images?.length?raw.reference_images:raw.image_url?[raw.image_url]:[];
 if(refs.length) {
   const variant=model.replace('text-to-image','image-to-image').replace('text-to-video','image-to-video');
   if(schemas[variant]) model=variant;
 }
 const schema=schemas[model];
 if(!schema) throw new Error(`The API contract for ${model} is not verified in this dashboard. Choose a documented model such as Qwen Image 2.1 or Kling 3.0.`);
 const props=schema.properties,input={};
 for(const [key,rule] of Object.entries(props)) if(rule.default!==undefined) input[key]=rule.default;
 input.prompt=prompt;
 if(props.aspect_ratio) input.aspect_ratio=raw.aspect_ratio||props.aspect_ratio.default||'1:1';
 if(props.image_size && raw.aspect_ratio) input.image_size=({'1:1':'square_hd','16:9':'landscape_16_9','9:16':'portrait_16_9'})[raw.aspect_ratio];
 if(props.duration && raw.duration) input.duration=props.duration.type==='integer'||props.duration.type==='number'?parseInt(raw.duration):String(parseInt(raw.duration));
 if(props.resolution && raw.resolution) {
   const choices=props.resolution.enum||[];
   const wanted=raw.resolution.toUpperCase();
   const variants=raw.duration?({'1k':['720p','768P','1K'],'2k':['1080p','2K'],'4k':['4k','4K','2160p']}[raw.resolution]||[]):[wanted];
   input.resolution=variants.find(v=>choices.includes(v))||wanted;
 }
 if(props.negative_prompt && raw.negative_prompt) input.negative_prompt=raw.negative_prompt;
 if(refs.length) {
   const field=['image_urls','input_urls','image_input','image_url','image'].find(k=>props[k]);
   if(!field) throw new Error(`${model} does not accept image references. Remove the attachment or choose an image editing model.`);
   input[field]=props[field].type==='array'?refs:refs[0];
 }
 for(const key of schema.required) {
   if(input[key]!==undefined) continue;
   const rule=props[key];
   if(rule?.type==='boolean') input[key]=false;
   else if(rule?.type==='array' && key==='multi_prompt') input[key]=[];
   else throw new Error(`${model} requires ${key}. Choose a model compatible with the available inputs.`);
 }
 for(const [key,value] of Object.entries(input)) {
   const rule=props[key]; if(!rule) {delete input[key];continue;}
   if(rule.enum && !rule.enum.includes(value)) throw new Error(`${model}: ${key} must be one of ${rule.enum.join(', ')}.`);
   if(rule.maxLength && typeof value==='string' && value.length>rule.maxLength) throw new Error(`${model}: ${key} exceeds ${rule.maxLength} characters.`);
 }
 return {model,input};
}
module.exports={aliases,buildInput};
