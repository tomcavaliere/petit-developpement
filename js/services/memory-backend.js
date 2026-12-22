// memory-backend.js
// Remplace les globales window._fb* (RTDB, Auth, Storage) par un arbre en
// mémoire. Deux usages : le voyage d'exemple (volatil) et les voyages
// enregistrés dans le navigateur (persist / saveFile fournis par trip-store.js).
// Les appelants (Db, photos, admin…) ne voient pas la différence.

var MemoryBackend=(function(){
  var Core=window.DemoCore;
  var _tree={};
  var _listeners=[];
  var _authObservers=[];
  var _opts={};

  function _clone(v){
    return (v===null||v===undefined)?null:JSON.parse(JSON.stringify(v));
  }
  function _snapshotAt(path){
    return Core.makeSnapshot(Core.pathGet(_tree,path));
  }
  // Re-notifie tous les listeners après chaque écriture : couvre la sémantique
  // ancêtre/descendant de Firebase sans complexité (données minuscules).
  function _changed(){
    if(_opts.persist)_opts.persist(_tree);
    _listeners.slice().forEach(function(l){
      setTimeout(function(){if(l.active)l.cb(_snapshotAt(l.path));},0);
    });
  }
  function _notifyAuth(){
    _authObservers.slice().forEach(function(cb){
      setTimeout(function(){cb(window._fbAuth.currentUser);},0);
    });
  }

  function _installDb(){
    window._fbDb={memory:true};
    window._fbRef=function(db,path){return {path:path};};
    window._fbGet=function(ref){return Promise.resolve(_snapshotAt(ref.path));};
    window._fbSet=function(ref,value){
      Core.pathSet(_tree,ref.path,_clone(value));
      _changed();
      return Promise.resolve();
    };
    window._fbRemove=function(ref){
      Core.pathRemove(_tree,ref.path);
      _changed();
      return Promise.resolve();
    };
    window._fbOnValue=function(ref,cb){
      var l={path:ref.path,cb:cb,active:true};
      _listeners.push(l);
      setTimeout(function(){if(l.active)cb(_snapshotAt(l.path));},0);
      return function(){
        l.active=false;
        var i=_listeners.indexOf(l);
        if(i!==-1)_listeners.splice(i,1);
      };
    };
  }

  function _installAuth(user){
    window._fbAuth={currentUser:user||null};
    window._fbOnAuth=function(auth,cb){
      _authObservers.push(cb);
      setTimeout(function(){cb(window._fbAuth.currentUser);},0);
      return function(){
        var i=_authObservers.indexOf(cb);
        if(i!==-1)_authObservers.splice(i,1);
      };
    };
    window._fbSignIn=function(){
      window._fbAuth.currentUser=user;
      _notifyAuth();
      return Promise.resolve({user:user});
    };
    window._fbSignOut=function(){
      window._fbAuth.currentUser=null;
      _notifyAuth();
      return Promise.resolve();
    };
  }

  function _installStorage(){
    window._fbStorage={memory:true};
    window._fbStorageRef=function(storage,path){return {path:path};};
    window._fbUploadResumable=function(ref,blob){
      var size=(blob&&blob.size)||0;
      var task={
        _cancelled:false,
        snapshot:{ref:{path:ref.path,_blob:blob},bytesTransferred:size,totalBytes:size},
        on:function(evt,onProgress,onError,onDone){
          setTimeout(function(){
            if(task._cancelled)return;
            if(onProgress)onProgress(task.snapshot);
            var saved=_opts.saveFile?_opts.saveFile(ref.path,blob):Promise.resolve();
            saved.then(function(){if(onDone)onDone();}).catch(function(err){if(onError)onError(err);});
          },50);
        },
        cancel:function(){task._cancelled=true;return true;}
      };
      return task;
    };
    window._fbGetDownloadURL=function(ref){
      return Promise.resolve(ref&&ref._blob?URL.createObjectURL(ref._blob):'');
    };
    window._fbDeleteObject=function(ref){
      return _opts.deleteFile&&ref?_opts.deleteFile(ref.path):Promise.resolve();
    };
  }

  /**
   * Installe le stockage en mémoire à la place de Firebase.
   * @param {object} tree  contenu initial (cloné)
   * @param {{user:object, persist?:function(object):void, saveFile?:function(string,Blob):Promise, deleteFile?:function(string):Promise}} opts
   */
  function install(tree,opts){
    _tree=_clone(tree)||{};
    _opts=opts||{};
    _installDb();
    _installAuth(_opts.user);
    _installStorage();
  }

  return {install:install};
})();
window.MemoryBackend=MemoryBackend;
