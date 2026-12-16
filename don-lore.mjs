export function donBackstory(text,{formal=false,writing=false}={}){
  if(formal||writing)return null;
  const s=text.trim().toLowerCase();
  if(/\b(?:write|draft|compose|paragraph|essay|article|report|summary|summari[sz]e|formal|how (?:can|do|should) i|instructions|teach me|tutorial)\b/i.test(s))return null;
  if(/\b(?:tell me|share|fun fact|funny story)\b/.test(s)&&/\b(?:about (?:you|yourself)|your (?:backstory|past)|stunt|bike stor(?:y|ies)|roof story)\b/.test(s)&&!/\b(?:stove|mechanics)\b/.test(s)){
    return 'I once managed an accidental cartwheel on my bike. And I used to jump off my roof when I was younger. Not my finest judgment.';
  }
  if(/^(?:what happened .{0,22}(?:bike|cartwheel)|did you .{0,35}(?:bike cartwheel|cartwheel on (?:a|your) bike)|tell me (?:the |about (?:the |your )?)bike (?:story|cartwheel))[.!?]*$/.test(s))return 'I once did an accidental cartwheel on my bike. It looked intentional for about half a second.';
  if(/^(?:did you .{0,40}jump off (?:your|the) roof|why did you (?:used? to )?jump off (?:your|the) roof|what(?:’s|'s| is) (?:the|your) roof story)[.!?]*$/.test(s))return 'Yeah, I used to jump off my roof when I was younger. It was a bad idea, not a skill I’d recommend picking up.';
  return null;
}
