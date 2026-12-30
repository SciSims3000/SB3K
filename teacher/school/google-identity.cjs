'use strict';
// Server-side adapter for the official google-auth-library OAuth2Client.
// Deliberately not wired to a deployed endpoint. The application must issue,
// store and atomically consume a one-time nonce tied to the browser session.
function googleVerifier({client,clientId,hostedDomain,consumeNonce,now=()=>Date.now()}){
 if(!client||typeof client.verifyIdToken!=='function'||typeof clientId!=='string'||!clientId||typeof hostedDomain!=='string'||!hostedDomain||typeof consumeNonce!=='function')throw Error('Invalid Google verifier configuration.');
 return async function verify(idToken,serverChallenge){
  try{
   if(typeof idToken!=='string'||!idToken||idToken.length>16000||typeof serverChallenge!=='string'||!serverChallenge)throw Error();
   const ticket=await client.verifyIdToken({idToken,audience:clientId});
   const p=ticket.getPayload();
   if(!p||!['accounts.google.com','https://accounts.google.com'].includes(p.iss)||p.aud!==clientId||p.hd!==hostedDomain||p.email_verified!==true||typeof p.sub!=='string'||!p.sub||typeof p.email!=='string'||!Number.isFinite(p.exp)||p.exp<=now()/1000||p.nonce!==serverChallenge)throw Error();
   if(!await consumeNonce(serverChallenge))throw Error();
   return {iss:'https://accounts.google.com',sub:p.sub,hd:p.hd,email_verified:true,email:p.email};
  }catch{throw Error('Identity verification failed.');}
 };
}
module.exports={googleVerifier};
