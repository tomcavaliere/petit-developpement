// comments.js
// Stage comments: rendering, posting, deletion, cooldown,
// admin likes and admin replies.

// Tracks which comment reply forms are currently open.
// Key: "date/commentId", value: true
var _replyOpen = {};
var _replyThreadOpen = {};

function _makeCommentEntityId(prefix){
  return prefix+Date.now()+'_'+Math.random().toString(36).slice(2,6);
}

function _copyNonEmptyObject(source,key){
  var value=source&&source[key];
  return value&&typeof value==='object'&&Object.keys(value).length
    ? Object.assign({},value)
    : null;
}

function _deleteEmptyChild(obj,key){
  if(obj&&obj[key]&&typeof obj[key]==='object'&&!Object.keys(obj[key]).length){
    delete obj[key];
  }
}

function _replyKey(date,id){
  return date+'/'+id;
}

function _replyCooldownKey(date,id){
  return 'ev1-reply-last-'+date+'-'+id;
}

function _getLastReplyTs(date,id){
  return parseInt(localStorage.getItem(_replyCooldownKey(date,id)),10)||0;
}

function _setLastReplyTs(date,id){
  localStorage.setItem(_replyCooldownKey(date,id),String(Date.now()));
}

function _normalizeAdminReplyAuthorName(value){ return CommentsCore.normalizeAdminReplyAuthorName(value,trip.riders); }

/**
 * Résout le nom à afficher pour la réponse admin courante.
 * Priorité: displayName Firebase, puis email, puis fallback normalisé "Admin".
 * @returns {string}
 */
function _getCurrentAdminReplyAuthorName(){
  var user=window._fbAuth&&window._fbAuth.currentUser;
  var candidate=user&&typeof user.displayName==='string'&&user.displayName.trim()
    ? user.displayName
    : (user&&typeof user.email==='string'?user.email:'');
  return _normalizeAdminReplyAuthorName(candidate);
}

function _normalizeCommentReply(raw){ return CommentsCore.normalizeCommentReply(raw,trip.riders); }

function _ensureLocalCommentReply(date,id){
  var current=_normalizeCommentReply(commentReplies[date]&&commentReplies[date][id]);
  var next={
    text:current&&current.text?current.text:'',
    ts:current&&current.ts?current.ts:0,
    authorName:current?current.authorName:_normalizeAdminReplyAuthorName('')
  };
  var likesCopy=_copyNonEmptyObject(current,'likes');
  var repliesCopy=_copyNonEmptyObject(current,'replies');
  if(likesCopy)next.likes=likesCopy;
  if(repliesCopy)next.replies=repliesCopy;
  if(!commentReplies[date])commentReplies[date]={};
  commentReplies[date][id]=next;
  return commentReplies[date][id];
}

function _commentHeadHtml(name,ts,pending){
  return '<div class="comment-head"><b>'+escHtml(name)+'</b><time>'+formatTime(ts)+(pending?', envoi en cours':'')+'</time></div>';
}

function _renderReplyThreadRepliesHtml(date,id,reply){
  return Object.keys(reply.replies||{}).sort(function(a,b){
    return ((reply.replies[a]||{}).ts||0)-((reply.replies[b]||{}).ts||0);
  }).map(function(replyId){
    var item=reply.replies[replyId];
    if(!item||typeof item!=='object')return '';
    return '<div class="comment-reply">'+icon('reply')+'<div>'+_commentHeadHtml(item.name||'Visiteur',item.ts)+
      '<p class="comment-text">'+escHtml(item.text||'')+'</p>'+
      (isAdmin?'<div class="comment-actions"><button data-action="deleteReplyThreadItem" data-arg="'+escAttr(date)+'" data-arg2="'+escAttr(id)+'" data-arg3="'+escAttr(replyId)+'">Supprimer</button></div>':'')+
      '</div></div>';
  }).join('');
}

// Réponse du voyageur sous un commentaire, avec les réactions des lecteurs.
function _replyHtml(i,id,reply,ctx){
  var ids='data-arg="'+escAttr(i)+'" data-arg2="'+escAttr(id)+'"';
  var likes=Object.keys(reply.likes||{}).length,liked=!!(ctx.visitorId&&(reply.likes||{})[ctx.visitorId]);
  var open=!!_replyThreadOpen[_replyKey(i,id)],actions='';
  if(ctx.canWrite){
    actions='<button data-action="likeReply" '+ids+' aria-pressed="'+liked+'">'+icon(liked?'heart-fill':'heart')+(likes?likes+' ':'')+'J\'aime</button>'+
      '<button data-action="toggleReplyThreadForm" '+ids+'>'+(open?'Annuler':'Répondre')+'</button>';
  }else{
    if(likes)actions='<span class="comment-like-view">'+icon('heart-fill')+likes+'</span>';
    if(isAdmin)actions+='<button data-action="deleteReply" '+ids+'>Supprimer la réponse</button>';
  }
  return '<div class="comment-reply">'+icon('reply')+'<div>'+_commentHeadHtml(reply.authorName,reply.ts)+
    '<p class="comment-reply-text">'+escHtml(reply.text)+'</p>'+
    (actions?'<div class="comment-actions">'+actions+'</div>':'')+
    _renderReplyThreadRepliesHtml(i,id,reply)+
    (ctx.canWrite&&open?
      '<div class="comment-reply-form"><textarea id="reply-thread-txt-'+escAttr(i)+'-'+escAttr(id)+'" rows="2" placeholder="Ta réponse" aria-label="Ta réponse" maxlength="'+Utils.LIMITS.COMMENT_TEXT+'"></textarea>'+
      '<button class="btn" data-action="postReplyThread" '+ids+'>Envoyer</button></div>':'')+
    '</div></div>';
}

function _commentHtml(i,id,c,ctx){
  var ids='data-arg="'+escAttr(i)+'" data-arg2="'+escAttr(id)+'"';
  var liked=!!(commentLikes[i]&&commentLikes[i][id]);
  var reply=_normalizeCommentReply(commentReplies[i]&&commentReplies[i][id]);
  var open=!!_replyOpen[_replyKey(i,id)],html;
  html='<div class="comment-card">'+_commentHeadHtml(c.name,c.ts,c._pending)+'<p class="comment-text">'+escHtml(c.text)+'</p>';
  if(isAdmin){
    html+='<div class="comment-actions">'+
      '<button data-action="likeComment" '+ids+' aria-pressed="'+liked+'">'+icon(liked?'heart-fill':'heart')+'J\'aime</button>'+
      '<button data-action="toggleReplyForm" '+ids+'>'+(open?'Annuler':reply?'Modifier la réponse':'Répondre')+'</button>'+
      '<button data-action="deleteComment" '+ids+'>Supprimer</button></div>';
  }else if(liked){
    html+='<span class="comment-like-view">'+icon('heart-fill')+'Aimé par '+escHtml(trip.riders[0]||'le voyageur')+'</span>';
  }
  if(reply)html+=_replyHtml(i,id,reply,ctx);
  if(isAdmin&&open){
    html+='<div class="comment-reply-form"><textarea id="reply-txt-'+escAttr(i)+'-'+escAttr(id)+'" rows="2" placeholder="Ta réponse" aria-label="Ta réponse" maxlength="'+Utils.LIMITS.COMMENT_TEXT+'">'+(reply?escHtml(reply.text):'')+'</textarea>'+
      '<button class="btn" data-action="postReply" '+ids+'>Envoyer</button></div>';
  }
  return html+'</div>';
}

function renderStageCommentsHtml(i){
  var stageCmts=comments[i]||{},ei=escAttr(i);
  var name=isAdmin?'':getVisitorName();
  var ctx={canWrite:!isAdmin&&!visitorWritesDisabled(),visitorId:name?peekVisitorId():''};
  var ids=Object.keys(stageCmts).sort(function(a,b){return (stageCmts[a].ts||0)-(stageCmts[b].ts||0);});
  var html='<div class="stage-comments" id="scmts-'+ei+'">'+
    ids.map(function(id){return _commentHtml(i,id,stageCmts[id],ctx);}).join('');
  if(ctx.canWrite){
    html+='<div class="comment-form comment-form-visitor" data-stage-date="'+ei+'">'+
      '<label for="ctxt-'+ei+'">Un mot pour '+escHtml((trip.riders||[]).join(' et ')||'le voyageur')+'</label>'+
      '<textarea id="ctxt-'+ei+'" rows="2" maxlength="'+Utils.LIMITS.COMMENT_TEXT+'"></textarea>'+
      '<button class="btn comment-send" data-action="postComment" data-arg="'+ei+'">Envoyer</button>'+
      (name&&window.SHARED_MODE?'<span class="muted">En tant que '+escHtml(name)+' <button class="link" data-action="showVisitorGate">Changer</button></span>':'')+'</div>';
  }
  return html+'</div>';
}

function _commentCooldownKey(date){return'ev1-cmt-last-'+date;}
function _getLastCommentTs(date){return parseInt(localStorage.getItem(_commentCooldownKey(date)))||0;}
function _setLastCommentTs(date){localStorage.setItem(_commentCooldownKey(date),String(Date.now()));}

function postComment(i){
  if(visitorWritesDisabled())return;
  var name=getVisitorName();
  var txtEl=document.getElementById('ctxt-'+i);
  var sendBtn=document.querySelector('#scmts-'+i+' .comment-send');
  var text=txtEl?txtEl.value.trim():'';
  var v=Utils.validateComment({name:name,text:text});
  if(!v.ok){
    if(!name){
      showToast('Identifie-toi pour poster un commentaire.','warn');
      showVisitorGate();
      return;
    }
    if(!text&&txtEl){txtEl.focus();}
    return;
  }
  // Cooldown anti-spam : 30s entre deux commentaires sur la même étape
  var lastSent=_getLastCommentTs(i);
  if(Utils.isCommentOnCooldown(lastSent)){
    var secs=Utils.commentCooldownRemaining(lastSent);
    showToast('Encore '+secs+' seconde'+(secs>1?'s':'')+' avant ton prochain commentaire.','warn');
    return;
  }
  // Verrou anti-double-clic
  if(sendBtn)sendBtn.disabled=true;
  var id=_makeCommentEntityId('c');
  var data={name:name,text:text,ts:Date.now()};
  // Optimistic UI
  if(!comments[i])comments[i]={};
  comments[i][id]=Object.assign({},data,{_pending:true});
  // Vider AVANT le re-rendu : patchStageComments reporte les brouillons.
  if(txtEl)txtEl.value='';
  patchStageComments(i);
  _setLastCommentTs(i);
  tryWrite('set','comments/'+i+'/'+id,data).then(function(){
    if(sendBtn)sendBtn.disabled=false;
  }).catch(function(){
    if(sendBtn)sendBtn.disabled=false;
  });
}

function deleteComment(i,id){
  if(!isAdmin)return;
  confirmDialog({
    title:'Supprimer ce commentaire ?',
    message:'Il sera supprimé définitivement, avec sa réponse.'
  }).then(function(ok){
    if(!ok)return;
    if(comments[i]){delete comments[i][id];patchStageComments(i);}
    tryWrite('remove','comments/'+i+'/'+id);
    // Cleanup associated like and reply
    if(commentLikes[i])delete commentLikes[i][id];
    tryWrite('remove','commentLikes/'+i+'/'+id);
    if(commentReplies[i])delete commentReplies[i][id];
    tryWrite('remove','commentReplies/'+i+'/'+id);
  });
}

function likeComment(date,id){
  if(!isAdmin)return;
  var liked=!!(commentLikes[date]&&commentLikes[date][id]);
  if(liked){
    if(commentLikes[date])delete commentLikes[date][id];
    tryWrite('remove','commentLikes/'+date+'/'+id).catch(function(err){
      console.error('[likeComment] remove failed',err);
    });
  }else{
    if(!commentLikes[date])commentLikes[date]={};
    commentLikes[date][id]=true;
    tryWrite('set','commentLikes/'+date+'/'+id,true).catch(function(err){
      console.error('[likeComment] set failed',err);
    });
  }
  patchStageComments(date);
}

function toggleReplyForm(date,id){
  if(!isAdmin)return;
  var key=_replyKey(date,id);
  _replyOpen[key]=!_replyOpen[key];
  patchStageComments(date);
  // Auto-focus textarea when opening
  if(_replyOpen[key]){
    setTimeout(function(){
      var ta=document.getElementById('reply-txt-'+date+'-'+id);
      if(ta)ta.focus();
    },0);
  }
}

function postReply(date,id){
  if(!isAdmin)return;
  var txtEl=document.getElementById('reply-txt-'+date+'-'+id);
  var text=txtEl?txtEl.value.trim():'';
  if(!text){if(txtEl)txtEl.focus();return;}
  var current=_normalizeCommentReply(commentReplies[date]&&commentReplies[date][id]);
  var data={text:text,ts:Date.now(),authorName:_getCurrentAdminReplyAuthorName()};
  // Préserver les interactions visiteurs existantes quand un admin modifie sa réponse.
  var likesCopy=_copyNonEmptyObject(current,'likes');
  var repliesCopy=_copyNonEmptyObject(current,'replies');
  if(likesCopy)data.likes=likesCopy;
  if(repliesCopy)data.replies=repliesCopy;
  if(!commentReplies[date])commentReplies[date]={};
  commentReplies[date][id]=data;
  delete _replyOpen[_replyKey(date,id)];
  patchStageComments(date);
  tryWrite('set','commentReplies/'+date+'/'+id,data).catch(function(err){
    console.error('[postReply]',err);
  });
}

function deleteReply(date,id){
  if(!isAdmin)return;
  if(commentReplies[date])delete commentReplies[date][id];
  delete _replyOpen[_replyKey(date,id)];
  delete _replyThreadOpen[_replyKey(date,id)];
  patchStageComments(date);
  tryWrite('remove','commentReplies/'+date+'/'+id).catch(function(err){
    console.error('[deleteReply]',err);
  });
}

function likeReply(date,id){
  if(isAdmin||visitorWritesDisabled())return;
  var name=getVisitorName();
  if(!name){
    showToast('Identifie-toi pour aimer une réponse.','warn');
    showVisitorGate();
    return;
  }
  var reply=_normalizeCommentReply(commentReplies[date]&&commentReplies[date][id]);
  if(!reply)return;
  var target=_ensureLocalCommentReply(date,id);
  var vid=getVisitorId();
  _saveVisitorProfile(vid);
  if(!target.likes||typeof target.likes!=='object')target.likes={};
  if(target.likes[vid]){
    delete target.likes[vid];
    _deleteEmptyChild(target,'likes');
    tryWrite('remove','commentReplies/'+date+'/'+id+'/likes/'+vid).catch(function(err){
      console.error('[likeReply] remove failed',err);
    });
  }else{
    target.likes[vid]=true;
    tryWrite('set','commentReplies/'+date+'/'+id+'/likes/'+vid,true).catch(function(err){
      console.error('[likeReply] set failed',err);
    });
  }
  patchStageComments(date);
}

function toggleReplyThreadForm(date,id){
  if(isAdmin||visitorWritesDisabled())return;
  var reply=_normalizeCommentReply(commentReplies[date]&&commentReplies[date][id]);
  if(!reply)return;
  var key=_replyKey(date,id);
  _replyThreadOpen[key]=!_replyThreadOpen[key];
  patchStageComments(date);
  if(_replyThreadOpen[key]){
    setTimeout(function(){
      var ta=document.getElementById('reply-thread-txt-'+date+'-'+id);
      if(ta)ta.focus();
    },0);
  }
}

function postReplyThread(date,id){
  if(isAdmin||visitorWritesDisabled())return;
  var name=getVisitorName();
  var txtEl=document.getElementById('reply-thread-txt-'+date+'-'+id);
  var text=txtEl?txtEl.value.trim():'';
  var validation=Utils.validateComment({name:name,text:text});
  if(!validation.ok){
    if(!name){
      showToast('Identifie-toi pour répondre à l’admin.','warn');
      showVisitorGate();
      return;
    }
    if(!text&&txtEl)txtEl.focus();
    return;
  }
  var reply=_normalizeCommentReply(commentReplies[date]&&commentReplies[date][id]);
  if(!reply)return;
  var lastSent=_getLastReplyTs(date,id);
  if(Utils.isCommentOnCooldown(lastSent)){
    var secs=Utils.commentCooldownRemaining(lastSent);
    showToast('Encore '+secs+' seconde'+(secs>1?'s':'')+' avant ta prochaine réponse.','warn');
    return;
  }
  var vid=getVisitorId();
  var replyId=_makeCommentEntityId('vr');
  var data={name:name,text:text,ts:Date.now()};
  var target=_ensureLocalCommentReply(date,id);
  _saveVisitorProfile(vid);
  if(!target.replies||typeof target.replies!=='object')target.replies={};
  target.replies[replyId]=data;
  delete _replyThreadOpen[_replyKey(date,id)];
  if(txtEl)txtEl.value='';
  patchStageComments(date);
  _setLastReplyTs(date,id);
  tryWrite('set','commentReplies/'+date+'/'+id+'/replies/'+replyId,data).catch(function(err){
    console.error('[postReplyThread]',err);
  });
}

function deleteReplyThreadItem(date,id,replyId){
  if(!isAdmin)return;
  var stageReplies=commentReplies[date];
  var entry=stageReplies&&stageReplies[id];
  var normalized=_normalizeCommentReply(entry);
  if(!normalized||!normalized.replies||!normalized.replies[replyId])return;
  var target=_ensureLocalCommentReply(date,id);
  if(target.replies)delete target.replies[replyId];
  _deleteEmptyChild(target,'replies');
  patchStageComments(date);
  tryWrite('remove','commentReplies/'+date+'/'+id+'/replies/'+replyId).catch(function(err){
    console.error('[deleteReplyThreadItem]',err);
  });
}

// Le bloc commentaires est re-rendu en entier (lazy load, listener temps
// réel admin…) : les brouillons en cours de saisie sont reportés.
function patchStageComments(i){
  var container=document.getElementById('scmts-'+i);
  if(!container)return;
  var saved=captureTextareaDrafts(container);
  var tmp=document.createElement('div');
  tmp.innerHTML=renderStageCommentsHtml(i);
  var next=tmp.firstChild;
  container.replaceWith(next);
  restoreTextareaDrafts(next,saved);
}
