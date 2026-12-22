// expenses.js
// Dépenses : ajout, suppression, qui doit combien, répartition et liste.
// Longueur d'un trait = montant ; sa couleur = la journée.

function addExpense(){
  var date=document.getElementById('depDate').value;
  var cat=document.getElementById('depCat').value;
  var amount=parseFloat(document.getElementById('depAmount').value);
  var desc=document.getElementById('depDesc').value.trim();
  var paidBy=document.getElementById('depPaidBy').value;
  var v=Utils.validateExpense({amount:amount,cat:cat,date:date,desc:desc||undefined,paidBy:paidBy},trip.riders);
  if(!v.ok){showToast(v.error,'warn');return;}
  var id='d'+Date.now()+'_'+Math.random().toString(36).slice(2,5);
  var exp={date:date,cat:cat,amount:amount,desc:desc||cat,paidBy:paidBy,ts:Date.now()};
  // Optimistic UI
  expenses[id]=Object.assign({},exp,{_pending:true});
  saveExpensesCache();
  Events.emit('state:expenses-changed');
  document.getElementById('depAmount').value='';
  document.getElementById('depDesc').value='';
  tryWrite('set','expenses/'+id,exp);
}

function euros(n,decimals){
  var v=Number(n)||0,d=decimals===undefined?2:decimals;
  var parts=v.toFixed(d).split('.');
  return parts[0].replace(/\B(?=(\d{3})+$)/g,'\u00a0')+(parts[1]?','+parts[1]:'')+'\u00a0€';
}

function deleteExpense(id){
  if(!isAdmin)return;
  var exp=expenses[id];
  confirmDialog({
    title:'Supprimer cette dépense ?',
    message:exp?(exp.desc||exp.cat)+', '+euros(exp.amount)+'.':'Elle sera supprimée définitivement.'
  }).then(function(ok){
    if(!ok)return;
    delete expenses[id];
    saveExpensesCache();
    Events.emit('state:expenses-changed');
    tryWrite('remove','expenses/'+id);
  });
}

function _barHtml(label,value,share,cls){
  return '<div class="bar '+(cls||'')+'"><i style="--w:'+Math.max(.04,share).toFixed(3)+'"></i><span>'+escHtml(label)+'</span><b>'+value+'</b></div>';
}

function _expenseLead(s){
  var riders=trip.riders||[],lead='<b>'+euros(s.total,0)+'</b> en '+s.days+(s.days>1?' jours':' jour')+', soit <b>'+euros(s.perDay,0)+'</b> par jour. ';
  if(riders.length<2)return lead;
  if(!s.settlements.length)return lead+'Les comptes sont équilibrés.';
  return lead+s.settlements.map(function(x){
    return '<b>'+escHtml(x.from)+' doit '+euros(x.amount)+' à '+escHtml(x.to)+'</b>';
  }).join(', ')+'.';
}

function renderExpenses(){
  _fillExpenseForm();
  var s=Utils.summarizeExpenses(expenses,trip.riders);
  var box=document.getElementById('depSummary'),list=document.getElementById('depList');
  if(!s.total){
    box.innerHTML='<p class="dep-lead">Note ce que tu dépenses au fil des jours'+((trip.riders||[]).length>1?' : l\'application calcule qui doit combien à qui.':'.')+'</p>';
    list.innerHTML='';
    return;
  }
  var cats=Utils.EXPENSE_CATEGORIES.filter(function(c){return s.byCat[c];}).sort(function(a,b){return s.byCat[b]-s.byCat[a];});
  box.innerHTML='<p class="dep-lead">'+_expenseLead(s)+'</p><div class="bars">'+cats.map(function(c){
    return _barHtml(c,euros(s.byCat[c],0),s.byCat[c]/s.byCat[cats[0]]);
  }).join('')+'</div>';
  list.innerHTML=Object.keys(s.byDate).sort().reverse().map(function(date){
    var total=s.byDate[date].reduce(function(acc,x){return acc+(Number(x.expense.amount)||0);},0);
    var d=dayByDate(date);
    return '<section class="dep-day"><h3><span>'+(d?'Jour '+d.n+', ':'')+JournalCore.formatJournalDateLabel(date)+'</span><span>'+euros(total)+'</span></h3>'+
      s.byDate[date].map(function(item){
        var e=item.expense;
        return '<div class="dep-card"><div>'+escHtml(e.desc||e.cat)+'<small>'+escHtml(e.cat)+
          ((trip.riders||[]).length>1&&e.paidBy?', payé par '+escHtml(e.paidBy):'')+(e._pending?', envoi en cours':'')+'</small></div>'+
          '<b>'+euros(e.amount)+'</b>'+
          '<button class="btn-icon" data-action="deleteExpense" data-arg="'+escAttr(item.id)+'" aria-label="Supprimer : '+escAttr(e.desc||e.cat)+'">'+icon('trash')+'</button></div>';
      }).join('')+'</section>';
  }).join('');
}

// Listes issues des sources de vérité : catégories (Utils) et cyclistes (voyage).
function _fillExpenseForm(){
  var cat=document.getElementById('depCat'),by=document.getElementById('depPaidBy'),riders=trip.riders||[];
  function fill(el,values){
    var before=el.value;
    el.innerHTML=values.map(function(v){return '<option value="'+escAttr(v)+'">'+escHtml(v)+'</option>';}).join('');
    if(values.indexOf(before)!==-1)el.value=before;
  }
  if(!cat.options.length)fill(cat,Utils.EXPENSE_CATEGORIES);
  fill(by,riders);
  document.getElementById('depPaidByField').hidden=riders.length<2;
  var date=document.getElementById('depDate');
  if(!date.value)date.value=Utils.localISODate();
  document.getElementById('depDesc').setAttribute('maxlength',String(Utils.LIMITS.EXPENSE_DESC));
}

document.getElementById('depForm').addEventListener('submit',function(e){
  e.preventDefault();
  addExpense();
});

function initExpenses(){
  if(_unsubExpenses)_unsubExpenses();
  _unsubExpenses=Db.on('expenses',function(snap){
    expenses=snap.val()||{};
    saveExpensesCache();
    Events.emit('state:expenses-changed');
  });
}
