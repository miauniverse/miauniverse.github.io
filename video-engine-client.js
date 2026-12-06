// Client for a future authenticated Mia video backend. No provider secrets in browser.
export class MiaVideoClient {
  constructor(endpoint, getToken) {
    this.endpoint = new URL(endpoint);
    if (this.endpoint.protocol !== 'https:' && this.endpoint.hostname !== 'localhost') throw new Error('HTTPS required');
    this.getToken = getToken;
  }
  async request(path, options = {}) {
    const token = await this.getToken();
    if (!token) throw new Error('Authentification requise');
    const response = await fetch(new URL(path, this.endpoint), {
      ...options, cache: 'no-store', redirect: 'error',
      headers: {'Content-Type':'application/json', Authorization:'Bearer '+token}
    });
    if (!response.ok) throw new Error('Serveur vidéo : HTTP '+response.status);
    return response.json();
  }
  async generate({prompt, model='wan', duration=3, signal, onProgress=()=>{}}) {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length>2000) throw new Error('Description invalide');
    if (!['wan','cogvideox'].includes(model) || ![2,3,5].includes(duration)) throw new Error('Paramètres invalides');
    const job=await this.request('/video/jobs',{method:'POST',body:JSON.stringify({prompt,model,duration}),signal});
    if (typeof job.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(job.id)) throw new Error('Identifiant invalide');
    for(let i=0;i<180;i++){
      if(signal?.aborted) throw new DOMException('Annulé','AbortError');
      const status=await this.request('/video/jobs/'+encodeURIComponent(job.id),{signal});
      onProgress(status);
      if(status.state==='completed') return status;
      if(['failed','cancelled'].includes(status.state)) throw new Error('Génération interrompue');
      await new Promise(resolve=>setTimeout(resolve,5000));
    }
    throw new Error('Délai dépassé ; vérifier la tâche sur le serveur.');
  }
}
