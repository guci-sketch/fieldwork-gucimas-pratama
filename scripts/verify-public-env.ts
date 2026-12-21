// Build-time defence: runtime rejection is too late if a server key has already
// been substituted into a public JS bundle. Do not print env values in errors.
export function assertPublicSupabaseEnvironment(env:Record<string,string|undefined>){
  for(const [name,val] of Object.entries(env)){
    if(!name.startsWith('VITE_')||!val?.trim()) continue;
    const value=val.trim();
    if(/SERVICE_ROLE|SUPABASE_SECRET_KEY/i.test(name)||value.startsWith('sb_secret_'))
      throw new Error('Server credential must never be placed in public VITE_ environment variables.');
    if(name==='VITE_SUPABASE_ANON_KEY'){
      // Current publishable key or legacy JWT anon key. Test-only placeholders
      // are allowed for builds without real credentials; privileged JWTs are not.
      const parts=value.split('.');
      if(parts.length===3){
        let role:unknown;
        try{role=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')).role;}catch{throw new Error('Public Supabase JWT has invalid format.');}
        if(role!=='anon') throw new Error('Public Supabase key must have anon role.');
      }
    }
  }
}
