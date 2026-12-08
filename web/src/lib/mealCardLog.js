// Each deliberate log gets a new identity; queue retries retain that identity.
export async function queueMealCard(value,enqueue,newId=()=>crypto.randomUUID()){
 const id=newId();
 await enqueue(value,id);
 return id;
}
