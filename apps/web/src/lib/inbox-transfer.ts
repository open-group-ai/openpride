type Runtime = {sendMessage:(extension:string, request:{type:string;ticket:string})=>Promise<unknown>};
export async function receive(hash:string, runtime?:Runtime) {
  const match = /^#pride=([a-p]{32})\.([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.exec(hash);
  if (!runtime || !match) throw Error();
  const item = await runtime.sendMessage(match[1],{type:'openpride.capture',ticket:match[2]}) as {kind?:unknown;value?:unknown}|null;
  const value = item?.value;
  if (typeof value !== 'string' || !value.trim()) throw Error();
  if (item?.kind === 'poster' && value.length <= 1333332 && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(value))
    return {image:value,text:''};
  if (value.length <= 4096 && (item?.kind === 'invite' || (item?.kind === 'link' && /^https:\/\/\S+$/.test(value))))
    return {image:'',text:value};
  throw Error();
}
