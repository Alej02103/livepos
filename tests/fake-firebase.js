/* Simulador mínimo de Firebase (compat 10.x) para las pruebas de pantalla.
   - Guarda la "nube" en localStorage (__fs) y la comparte entre pestañas del mismo contexto,
     así dos páginas abiertas se sincronizan como dos equipos reales.
   - Usuarios en localStorage (__users: {email:{uid,email,pass}}); la sesión de cada pestaña en sessionStorage.
   - Solo imita lo que LIVEpos usa. Las reglas de seguridad reales se prueban aparte con el emulador oficial
     (tests/rules.test.js, en GitHub Actions). Aquí solo se imita una regla: listar tiendas = superadmin (__super). */
(function(){
  const FS_KEY='__fs', listeners=new Set();
  const load=()=>{ try{ return JSON.parse(localStorage.getItem(FS_KEY)||'{}'); }catch(e){ return {}; } };
  const save=db=>{ localStorage.setItem(FS_KEY, JSON.stringify(db)); };
  const clone=o=>o===undefined?undefined:JSON.parse(JSON.stringify(o));
  const segs=p=>p.split('/').filter(Boolean);
  const isDirectChild=(docPath,colPath)=>{ const d=segs(docPath), c=segs(colPath); return d.length===c.length+1 && c.every((s,i)=>d[i]===s); };
  const docsIn=colPath=>{ const db=load(); return Object.keys(db).filter(k=>isDirectChild(k,colPath)).sort().map(k=>({id:segs(k).pop(), data:db[k]})); };
  const DocSnap=(id,data)=>({id, exists:data!==undefined, data:()=>clone(data), metadata:{hasPendingWrites:false}});
  const QuerySnap=list=>{ const docs=list.map(d=>DocSnap(d.id,d.data)); return {docs, size:docs.length, empty:!docs.length, forEach:f=>docs.forEach(f), metadata:{hasPendingWrites:false}}; };
  const notify=()=>{ listeners.forEach(l=>{ try{ l(); }catch(e){ console.error(e); } }); };
  window.addEventListener('storage', e=>{ if(e.key===FS_KEY) notify(); });
  const write=fn=>{ const db=load(); fn(db); save(db); setTimeout(notify,0); };
  // FieldValue: arrayUnion, increment y delete, como en Firestore
  const FV={ arrayUnion:(...items)=>({__fv:'union',items:clone(items)}), increment:n=>({__fv:'inc',n}), delete:()=>({__fv:'del'}) };
  const aplicar=(doc,data)=>{ Object.keys(data).forEach(k=>{ const v=data[k];
    if(v && v.__fv==='union'){ const a=Array.isArray(doc[k])?doc[k]:[]; v.items.forEach(x=>{ if(!a.some(y=>JSON.stringify(y)===JSON.stringify(x))) a.push(x); }); doc[k]=a; }
    else if(v && v.__fv==='inc') doc[k]=(Number(doc[k])||0)+v.n;
    else if(v && v.__fv==='del') delete doc[k];
    else doc[k]=clone(v); }); };
  window.__fakeWrite=(path,fn)=>write(db=>fn(db[path]));   // para simular a otro equipo escribiendo
  const err=code=>Object.assign(new Error(code),{code});

  function DocRef(path){
    return {
      id:segs(path).pop(), path,
      collection:name=>ColRef(path+'/'+name),
      get:()=>Promise.resolve(DocSnap(segs(path).pop(), load()[path])),
      set:(data,opts)=>{ write(db=>{ db[path]=(opts&&opts.merge&&db[path])?Object.assign(db[path],clone(data)):clone(data); }); return Promise.resolve(); },
      update:data=>{ if(load()[path]===undefined) return Promise.reject(err('not-found')); write(db=>{ aplicar(db[path],data); }); return Promise.resolve(); },
      delete:()=>{ write(db=>{ delete db[path]; }); return Promise.resolve(); },
      onSnapshot:(cb,onErr)=>{ let last={}; const l=()=>{ const j=String(JSON.stringify(load()[path])); if(j===last) return; last=j; cb(DocSnap(segs(path).pop(), load()[path])); }; listeners.add(l); setTimeout(l,0); return ()=>listeners.delete(l); }
    };
  }
  function Query(colPath, filters){
    const run=()=>docsIn(colPath).filter(d=>filters.every(([f,op,v])=>op==='=='?(d.data||{})[f]===v:true));
    return {
      where:(f,op,v)=>Query(colPath, filters.concat([[f,op,v]])),
      get:()=>{
        if(colPath==='tiendas'){ // imita la regla: solo el administrador de LIVEpos lista tiendas
          const cu=firebase.apps[0]&&firebase.apps[0].auth().currentUser; const sup=(localStorage.getItem('__super')||'').split(',');
          if(!cu || !sup.includes(cu.uid)) return Promise.reject(err('permission-denied'));
        }
        return Promise.resolve(QuerySnap(run()));
      },
      onSnapshot:(cb,onErr)=>{ let last={}; const l=()=>{ const r=run(); const j=JSON.stringify(r); if(j===last) return; last=j; cb(QuerySnap(r)); }; listeners.add(l); setTimeout(l,0); return ()=>listeners.delete(l); }
    };
  }
  function ColRef(path){ return Object.assign(Query(path,[]), {path, doc:id=>DocRef(path+'/'+(id||('auto'+Date.now()+Math.random().toString(36).slice(2))))}); }

  function Firestore(){
    return {
      collection:name=>ColRef(name),
      enablePersistence:()=>Promise.resolve(),
      batch:()=>{ const ops=[]; return {
        set:(ref,data)=>{ ops.push(()=>ref.set(data)); },
        update:(ref,data)=>{ ops.push(()=>ref.update(data)); },
        delete:ref=>{ ops.push(()=>ref.delete()); },
        commit:()=>Promise.all(ops.map(f=>f())).then(()=>{ window.__batches=(window.__batches||0)+1; })
      }; }
    };
  }
  function Auth(appName){
    const KEY='__auth_'+appName; let cbs=[]; let persist=true;
    const users=()=>{ try{ return JSON.parse(localStorage.getItem('__users')||'{}'); }catch(e){ return {}; } };
    const cur=()=>{ try{ return JSON.parse(sessionStorage.getItem(KEY)||'null'); }catch(e){ return null; } };
    const setCur=u=>{ if(u && persist) sessionStorage.setItem(KEY,JSON.stringify(u)); else sessionStorage.removeItem(KEY); cbs.forEach(cb=>setTimeout(()=>cb(u),0)); };
    const a={
      get currentUser(){ return cur(); },
      setPersistence:p=>{ persist=p!=='none'; return Promise.resolve(); },
      onAuthStateChanged:cb=>{ cbs.push(cb); setTimeout(()=>cb(cur()),0); return ()=>{ cbs=cbs.filter(x=>x!==cb); }; },
      signInWithEmailAndPassword:(email,pass)=>{
        const u=users()[String(email).toLowerCase()];
        if(!u || u.pass!==pass) return Promise.reject(err('auth/invalid-credential'));
        const user={uid:u.uid,email:u.email}; setCur(user); return Promise.resolve({user});
      },
      createUserWithEmailAndPassword:(email,pass)=>{
        email=String(email).toLowerCase(); const all=users();
        if(all[email]) return Promise.reject(err('auth/email-already-in-use'));
        if(String(pass).length<6) return Promise.reject(err('auth/weak-password'));
        const u={uid:'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), email, pass};
        all[email]=u; localStorage.setItem('__users',JSON.stringify(all));
        const user={uid:u.uid,email}; if(persist) setCur(user); return Promise.resolve({user});
      },
      sendPasswordResetEmail:email=>{ window.__resetSent=email; return Promise.resolve(); },
      signOut:()=>{ setCur(null); return Promise.resolve(); }
    };
    return a;
  }
  const apps=[];
  function initializeApp(cfg,name){
    name=name||'[DEFAULT]';
    const app={name, options:cfg, _auth:null, _db:null, auth(){ return this._auth||(this._auth=Auth(name)); }, firestore(){ return this._db||(this._db=Firestore()); }};
    apps.push(app); return app;
  }
  const firebase={ apps, initializeApp,
    auth:Object.assign(()=>apps[0].auth(), {Auth:{Persistence:{NONE:'none',LOCAL:'local',SESSION:'session'}}}),
    firestore:Object.assign(()=>apps[0].firestore(), {FieldValue:FV}) };
  window.firebase=firebase;
})();
