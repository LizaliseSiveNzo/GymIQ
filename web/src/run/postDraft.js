// A tab may be reloaded while the photo picker or system share sheet is open.
// Keep one temporary editor per tab. No location points or original files here.
const key='gymiq.run.editor.v1'
const photoKey=key+'.image'
export function clearPost(){
  try{
    sessionStorage.removeItem(key)
    sessionStorage.removeItem(photoKey)
  }catch{/* Storage may be disabled. */}
}

export function readPost(user,run){
  try{
    const draft=JSON.parse(sessionStorage.getItem(key))
    if(!draft){clearPost();return null}
    if(!run||draft.user!==user||draft.date!==run.date||draft.metres!==run.metres||
       ![1080,1350].includes(draft.height)||!['photo','map','stats'].includes(draft.theme)||
       !Number.isFinite(draft.at)||Math.abs(Date.now()-draft.at)>30*60*1000){
      clearPost()
      return null
    }
    const {x,y,zoom}=draft.crop||{}
    if(![x,y,zoom].every(Number.isFinite)||x<0||x>1||y<0||y>1||zoom<1||zoom>3){
      clearPost()
      return null
    }
    return {...draft,privacy:draft.privacy!==false}
  }catch{clearPost();return null}
}

export function rememberPost(user,run,{height,theme,privacy,crop,hasPhoto}){
  try{
    sessionStorage.setItem(key,JSON.stringify({user,date:run.date,metres:run.metres,
      height,theme,privacy,crop,hasPhoto,at:Date.now()}))
  }catch{clearPost()}
}

export function rememberPhoto(photo){
  try{
    sessionStorage.removeItem(photoKey)
    if(photo)sessionStorage.setItem(photoKey,photo.toDataURL('image/jpeg',.88))
  }catch{/* Keep the in-memory photo usable if the tab is out of space. */}
}

export function photoSource(){
  try{
    const data=sessionStorage.getItem(photoKey)
    return data?.startsWith('data:image/jpeg;base64,')?data:null
  }catch{return null}
}
