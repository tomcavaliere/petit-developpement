// trip-store.js
// Voyages enregistrés dans ce navigateur (IndexedDB « petit-developpement »).
//   meta  : { id, name, km, days, updated }          liste de l'accueil
//   trips : { id, route, tree }                       itinéraire + contenu
//   files : clé « id/chemin » → Blob                  photos et vidéos
// Rien ne quitte l'appareil. Jamais de DOM ici.

var TripStore=(function(){
  var DB_NAME='petit-developpement';
  var OPEN_KEY='bt-open';
  var SAVE_DELAY_MS=250;
  var _dbPromise=null;
  var _pending=null;
  var _timer=null;

  function _open(){
    if(_dbPromise)return _dbPromise;
    _dbPromise=new Promise(function(resolve,reject){
      if(!window.indexedDB){reject(new Error('IndexedDB indisponible'));return;}
      var req=indexedDB.open(DB_NAME,1);
      req.onupgradeneeded=function(){
        req.result.createObjectStore('meta',{keyPath:'id'});
        req.result.createObjectStore('trips',{keyPath:'id'});
        req.result.createObjectStore('files');
      };
      req.onsuccess=function(){resolve(req.result);};
      req.onerror=function(){reject(req.error);};
    });
    return _dbPromise;
  }

  // Exécute fn(transaction) et résout avec le résultat de la requête rendue.
  function _tx(stores,mode,fn){
    return _open().then(function(db){
      return new Promise(function(resolve,reject){
        var tx=db.transaction(stores,mode);
        var req=fn(tx);
        tx.oncomplete=function(){resolve(req?req.result:undefined);};
        tx.onerror=function(){reject(tx.error);};
        tx.onabort=function(){reject(tx.error);};
      });
    });
  }

  function _filesRange(id){return IDBKeyRange.bound(id+'/',id+'/\uffff');}

  function openId(){
    try{return localStorage.getItem(OPEN_KEY)||'';}catch(e){console.error('[trip-store]',e);return '';}
  }
  function setOpen(id){
    try{
      if(id)localStorage.setItem(OPEN_KEY,id);else localStorage.removeItem(OPEN_KEY);
    }catch(e){console.error('[trip-store]',e);}
  }

  /** @returns {Promise<Array<{id:string,name:string,km:number,updated:number}>>} du plus récent au plus ancien */
  function list(){
    return _tx(['meta'],'readonly',function(tx){return tx.objectStore('meta').getAll();})
      .then(function(all){return all.sort(function(a,b){return b.updated-a.updated;});});
  }

  function _metaOf(trip){
    var info=trip.tree.trip||{};
    var pts=trip.route.pts;
    return {id:trip.id,name:info.name||'Mon voyage',km:Math.round(pts[pts.length-1][3]||0),
      days:Object.keys(trip.tree.stages||{}).length,updated:Date.now()};
  }

  function put(trip){
    return _tx(['meta','trips'],'readwrite',function(tx){
      tx.objectStore('meta').put(_metaOf(trip));
      tx.objectStore('trips').put(trip);
    });
  }

  /** Crée un voyage et l'ouvre au prochain chargement. */
  function create(route,tree){
    var id='t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    return put({id:id,route:route,tree:tree}).then(function(){setOpen(id);return id;});
  }

  function get(id){
    return _tx(['trips'],'readonly',function(tx){return tx.objectStore('trips').get(id);});
  }

  // Les URL d'objet ne survivent pas au rechargement : on les recrée depuis les fichiers.
  function _attachFiles(trip){
    var found=[];
    return _tx(['files'],'readonly',function(tx){
      var req=tx.objectStore('files').openCursor(_filesRange(trip.id));
      req.onsuccess=function(){
        var cur=req.result;
        if(!cur)return;
        found.push({path:String(cur.key).slice(trip.id.length+1),blob:cur.value});
        cur.continue();
      };
    }).then(function(){
      found.forEach(function(f){
        var seg=f.path.replace(/\.\w+$/,'').split('/');
        var node=trip.tree[seg[0]]&&trip.tree[seg[0]][seg[1]];
        if(!node||!node[seg[2]])return;
        var url=URL.createObjectURL(f.blob);
        if(seg[0]==='videos')node[seg[2]]=url;else node[seg[2]].url=url;
      });
      return trip;
    });
  }

  /** Charge un voyage prêt à afficher, ou null s'il n'existe plus. */
  function load(id){
    return get(id).then(function(trip){return trip?_attachFiles(trip):null;});
  }

  /** Écrit le contenu du voyage ouvert, au plus toutes les 250 ms. */
  function saveSoon(trip){
    _pending=trip;
    if(_timer)return;
    _timer=setTimeout(function(){
      flush().catch(function(err){
        console.error('[trip-store/save]',err);
        if(TripStore.onError)TripStore.onError(err);
      });
    },SAVE_DELAY_MS);
  }
  /** Écrit tout de suite ce qui attend (sortie de page). */
  function flush(){
    clearTimeout(_timer);_timer=null;
    if(!_pending)return Promise.resolve();
    var trip=_pending;_pending=null;
    return put(trip);
  }

  function saveFile(id,path,blob){
    return _tx(['files'],'readwrite',function(tx){tx.objectStore('files').put(blob,id+'/'+path);});
  }
  function deleteFile(id,path){
    return _tx(['files'],'readwrite',function(tx){tx.objectStore('files').delete(id+'/'+path);});
  }

  function remove(id){
    return _tx(['meta','trips','files'],'readwrite',function(tx){
      tx.objectStore('meta').delete(id);
      tx.objectStore('trips').delete(id);
      tx.objectStore('files').delete(_filesRange(id));
    }).then(function(){if(openId()===id)setOpen('');});
  }

  return {openId:openId,setOpen:setOpen,list:list,create:create,load:load,saveSoon:saveSoon,flush:flush,
    saveFile:saveFile,deleteFile:deleteFile,remove:remove,onError:null};
})();
window.TripStore=TripStore;
