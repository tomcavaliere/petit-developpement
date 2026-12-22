// videos.js
// Video upload and deletion — Firebase Storage (file) + RTDB (URL).

var _videoUploadsInProgress = 0;
var _videoUploadTasks = [];

function _setUploadBanner(visible){
  var el=document.getElementById('uploadBanner');
  if(el)el.classList.toggle('vis',visible);
}

window.addEventListener('beforeunload', function(e){
  if(_videoUploadsInProgress > 0){
    e.preventDefault();
    e.returnValue = '';
  }
});

function uploadVideo(date){
  if(!isAdmin)return;
  if(!isOnline){
    showToast('Envoi impossible hors ligne. Réessaie au retour du réseau.','warn',6000);
    return;
  }
  if(_quotaState.level==='block'){
    showToast('Stockage presque plein. Supprime d\'anciennes photos avant d\'en ajouter.','error',8000);
    return;
  }
  var input=document.createElement('input');
  input.type='file';input.accept='video/*';
  input.onchange=function(){
    var file=input.files[0];
    if(!file)return;
    var id='v'+Date.now()+'_'+Math.random().toString(36).slice(2,7);
    var addBtn=document.getElementById('videos-add-'+date);
    var progressSpan=addBtn?addBtn.querySelector('span:last-child'):null;
    if(addBtn)addBtn.classList.add('j-uploading');
    var sRef=window._fbStorageRef(window._fbStorage,'videos/'+date+'/'+id);
    var uploadTask=window._fbUploadResumable(sRef,file);
    _videoUploadTasks.push(uploadTask);
    _videoUploadsInProgress++;
    _setUploadBanner(true);
    uploadTask.on('state_changed',
      function(snapshot){
        var pct=Math.round(snapshot.bytesTransferred/snapshot.totalBytes*100);
        if(progressSpan)progressSpan.textContent=pct+'%';
      },
      function(err){
        _videoUploadTasks=_videoUploadTasks.filter(function(t){return t!==uploadTask;});
        if(_videoUploadsInProgress>0)_videoUploadsInProgress--;
        if(_videoUploadsInProgress===0)_setUploadBanner(false);
        console.error('[uploadVideo] upload failed',err);
        if(addBtn)addBtn.classList.remove('j-uploading');
        if(progressSpan)progressSpan.textContent='Vidéo';
      },
      function(){
        var snapRef=uploadTask.snapshot.ref;
        window._fbGetDownloadURL(snapRef)
          .then(function(url){
            return Db.set('videos/'+date+'/'+id,url).then(function(){return url;});
          })
          .then(function(url){
            _videoUploadTasks=_videoUploadTasks.filter(function(t){return t!==uploadTask;});
            if(_videoUploadsInProgress>0)_videoUploadsInProgress--;
            if(_videoUploadsInProgress===0)_setUploadBanner(false);
            if(!videos[date])videos[date]={};
            videos[date][id]=url;
            patchMedia(date);
            if(addBtn)addBtn.classList.remove('j-uploading');
            if(progressSpan)progressSpan.textContent='Vidéo';
          })
          .catch(function(err){
            _videoUploadTasks=_videoUploadTasks.filter(function(t){return t!==uploadTask;});
            if(_videoUploadsInProgress>0)_videoUploadsInProgress--;
            if(_videoUploadsInProgress===0)_setUploadBanner(false);
            console.error('[uploadVideo] post-upload failed',err);
            if(addBtn)addBtn.classList.remove('j-uploading');
            if(progressSpan)progressSpan.textContent='Vidéo';
          });
      }
    );
  };
  input.click();
}

function cancelAllUploads(){
  var tasks=_videoUploadTasks.slice();
  _videoUploadTasks=[];
  _videoUploadsInProgress=0;
  _setUploadBanner(false);
  tasks.forEach(function(t){
    try{t.cancel();}catch(e){console.error('[cancelAllUploads] cancel failed',e);}
  });
}

// Câblage direct — bypass de la délégation document pour cet overlay fixe.
(function(){
  var btn=document.getElementById('uploadBannerCancel');
  if(btn)btn.addEventListener('click',cancelAllUploads);
})();

function deleteVideo(date,id){
  if(!isAdmin)return;
  confirmDialog({
    title:'Supprimer cette vidéo ?',
    message:'Elle sera supprimée définitivement.'
  }).then(function(ok){
    if(!ok)return;
    var sRef=window._fbStorageRef(window._fbStorage,'videos/'+date+'/'+id);
    window._fbDeleteObject(sRef)
      .catch(function(err){console.error('[deleteVideo] storage delete failed',err);});
    Db.remove('videos/'+date+'/'+id)
      .catch(function(err){console.error('[deleteVideo] rtdb remove failed',err);});
    if(videos[date])delete videos[date][id];
    patchMedia(date);
  });
}
