function fieldOpsScope(documents) {
  const groups = [[],[],[],[],[]], notes = new Set(), warnings = new Set();
  let drops=0, cameras=0;
  const blocked = /[$€£]|\b(?:hours?|hrs?|labor|price\w*|pricing|costs?|rates?|amount|subtotal|total|tax|USD|discount|markup|margin|quote)\b|\d+\.\d{2}\b/i;
  const sources=documents.filter(d=>/^\s*Add\s*:/im.test(d.text));
  if(sources.length && sources.length<documents.length) warnings.add('Checklist uses documents with Add sections. Review other attachments separately.');
  for(const {text} of sources.length?sources:documents){
    let location='', active=false, previous='';
    const rows=text.replace(/\r/g,'').replace(/[•▪]/g,'\n• ').split('\n').map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
    for(let line of rows){
      if (/^Scope of Work$|^.*\b\d{5}\b.*\d{3}[-. ]\d{3}[-. ]\d{4}/i.test(line)) continue;
      if (/^(?:MDF|IDF\s*\d+)\b/i.test(line) && !/[|]/.test(line) && line.length<90 && !blocked.test(line)){
        location=line.replace(/\s*[-–—]\s*/,' – '); active=false; previous='';continue;
      }
      if (/^(Notes|Assumptions|Accepted by|Use Existing|Services|Subtotal|Total)\s*[:\b]?/i.test(line)){ active=false;previous='';continue; }
      if (/^Remove Existing\s*:/i.test(line)){
        active=false;previous='';
        const old=line.split(':').slice(1).join(':').trim();
        if(old&&!/^N\/?A$/i.test(old)&&!blocked.test(old)) groups[2].push('Equipment Removal | Remove '+old);
        continue;
      }
      if (/^(Add|Installation of)\s*:/i.test(line)){
        active=true;previous='';line=line.replace(/^[^:]+:\s*/,'').trim();if(!line)continue;
      }
      if(!active)continue;
      line=line.replace(/^[•*-]\s*/,'');
      if(blocked.test(line)){previous='';continue;}
      if(/scissor lift|FortiCare/i.test(line)){notes.add(line);continue;}
      if(!/^\(\s*\d+[^)]*\)\s*\S/.test(line)){
        if(previous && /^(?:wall penetrations|connectors|hangers|and |including |with )/i.test(line)) previous[previous.length-1]+=' '+line;
        else if(/^(install|remove|mount|connect|replace|provide|terminate|pull|test)\b/i.test(line)) groups[4].push('General | '+line);
        else warnings.add('Check unparsed lines against the original scope.');
        continue;
      }
      const count=Number(line.match(/\d+/)[0]);
      const path=/J-hooks?|wall penetrations|EMT conduit/i.test(line);
      const cable=/patch panel|CAT\s*6|keystone|patch cable/i.test(line);
      const camera=/\bdome cameras?\b/i.test(line);
      if(camera)cameras+=count;
      if(/CAT\s*6.*\bdrops?\b/i.test(line))drops+=count;
      const shared=camera||/outdoor cameras?|recorder|Coram|hard drives?/i.test(line);
      const engineer = /system engineer will install the recorder and Coram equipment and mount, connect and verify each camera/i.test(text.replace(/\s+/g,' '));
      const label=path?'Pathways':engineer&&(camera||/recorder|Coram server/i.test(line))?'System Engineer':shared?'':location;
      const action=camera&&/mount,?\s+connect and verify each camera/i.test(text.replace(/\s+/g," "))?'Mount, connect and verify':/licenses/i.test(line)?'Apply':path&&!/EMT/i.test(line)&&/wall penetrations/i.test(line)?'Complete':'Install';
      previous=groups[path?0:cable?1:3];
      previous.push((path||cable?'Cable Installation':'Equipment Installation')+' | '+(label?label+' — ':'')+action+' '+line);
    }
    for(const sentence of text.replace(/\s+/g,' ').split(/(?<=\.)\s+/)){
      if(/county will be responsible for dedicated power|recycled per request/i.test(sentence)&&!blocked.test(sentence))notes.add(sentence);
    }
    if(/system engineer/i.test(text))warnings.add('Confirm system engineer assignments before publishing.');
  }
  if(drops&&cameras&&drops!==cameras)warnings.add(drops+' CAT6 drops and '+cameras+' dome cameras. Confirm the difference.');
  const checklist=groups.flat();
  if(!checklist.length)warnings.add('No supported scope items found. Enter tasks manually before saving.');
  if(new Set(checklist).size!==checklist.length)warnings.add('Repeated items detected. Check for duplicate documents.');
  return {checklist,notes:[...notes],warnings:[...warnings]};
}




const db=supabase.createClient('https://bpkylkepfedooozlmhmn.supabase.co','sb_publishable_4WiiJRNszkNdiv67dfobuA_Nyei9wEf');

const $=id=>document.getElementById(id), el=(tag,text,p)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(p)p.append(x);return x};
let user,profile; const admin=()=>profile?.role==='admin';
function msg(t){$('message').textContent=t; $('message').className=t?'notice':''}function fail(e){msg(e.message||String(e))}async function q(p){const r=await p;if(r.error)throw r.error;return r.data}function button(p,t,f){const b=el('button',t,p);b.onclick=async()=>{b.disabled=true;msg('');try{await f()}catch(e){fail(e)}finally{b.disabled=false}};return b}function panel(){ $('view').replaceChildren();return el('section',null,$('view'))}function field(p,t,type='text',v=''){const l=el('label',t,p),x=el(type==='textarea'?'textarea':'input',null,l);if(type!=='textarea')x.type=type;x.value=v??'';return x}function select(p,t,values){const x=el('select',null,el('label',t,p));for(const v of values)el('option',v,x).value=v;return x}function heading(p,t){el('h3',t,p)}
async function start(){ $('nav').hidden=true; $('nav').replaceChildren();profile=null;user=null;const session=await q(db.auth.getSession());if(!session.session){login();return}user=session.session.user;profile=await q(db.from('employees').select('*').eq('id',user.id).single());if(!profile.active||!['admin','technician'].includes(profile.role)){await q(db.auth.signOut());login();throw Error('Account not active or authorized')}if(profile.must_change_password){passwordScreen(true);return}const n=$('nav');n.hidden=false;el('p',profile.full_name+' • '+profile.role,n);button(n,'Jobs',home);if(admin()){button(n,'+ New job',()=>editor());button(n,'Crew',crew)}button(n,'Change password',()=>passwordScreen(false));button(n,'Sign out',async()=>{await q(db.auth.signOut());await start()});await home()}
function passwordScreen(required){
 const p=panel();heading(p,required?'Password change required':'Change password');
 el('p',required?'Set a new password before accessing company jobs.':'Choose a new password for your account.',p);
 const pw=field(p,'New password','password'),confirm=field(p,'Confirm new password','password');
 pw.autocomplete=confirm.autocomplete='new-password';pw.minLength=confirm.minLength=12;
 button(p,'Save new password',async()=>{
  if(pw.value.length<12)throw Error('Use at least 12 characters.');
  if(pw.value!==confirm.value)throw Error('Passwords do not match.');
  await q(db.auth.updateUser({password:pw.value}));pw.value=confirm.value='';
  await start();
  if(profile?.must_change_password)throw Error('Password updated but access is still restricted. Contact your administrator.');
  msg('Password changed successfully.');
 });
 if(!required)button(p,'Cancel',home);
 else button(p,'Sign out',async()=>{await q(db.auth.signOut());await start()});
}
function login(){const p=panel();heading(p,'Employee sign in');const email=field(p,'Email','email'),pw=field(p,'Password','password');button(p,'Sign in',async()=>{await q(db.auth.signInWithPassword({email:email.value.trim(),password:pw.value}));await start()})}
async function home(){
  const jobs=await q(db.from('jobs').select('*').is('deleted_at',null).order('created_at',{ascending:false}));

  const p=panel();

  if(admin()){
    heading(p,'Administrator Dashboard');
    el('p','Welcome, '+profile.full_name,p);

    const stats=el('div',null,p);
    stats.className='stats';

    const counts=[
      ['Active Jobs',jobs.filter(j=>j.status!=='Completed').length],
      ['Pending QC',jobs.filter(j=>j.status==='Pending Review').length],
      ['Completed',jobs.filter(j=>j.status==='Completed').length]
    ];

    for(const [label,count] of counts){
      const card=el('div',null,stats);
      el('strong',count,card);
      el('small',label,card);
    }

    const grid=el('div',null,p);
    grid.className='dashboard-grid';

    function tile(icon,label,action){
      const b=button(grid,null,action||(()=>{}));
      b.className='dashboard-tile';
      const i=el('span',icon,b);
      i.className='tile-icon';
      i.setAttribute('aria-hidden','true');
      el('span',label,b);
      if(!action){
        b.disabled=true;
        el('small','Coming soon',b);
      }
    }

    tile('📥','Import Work Order',importWorkOrder);
    tile('➕','Create Job',()=>editor());
    tile('💼','Manage Jobs',()=>jobList('All Jobs',jobs));
    tile('👥','Manage Employees',crew);
    tile('📋','QC Review',()=>jobList('Pending QC',jobs.filter(j=>j.status==='Pending Review')));
    tile('✓','Completed Jobs',()=>jobList('Completed Jobs',jobs.filter(j=>j.status==='Completed')));
    tile('📊','Reports',null);
    tile('⚙','Settings',()=>passwordScreen(false));

  }else{
heading(p,'Technician Dashboard');
el('p','Welcome, '+profile.full_name,p);

const stats=el('div',null,p);
stats.className='stats';

const counts=[
  ['Assigned',jobs.filter(j=>j.status==='Assigned').length],
  ['In Progress',jobs.filter(j=>j.status==='In Progress').length],
  ['Pending QC',jobs.filter(j=>j.status==='Pending Review').length],
  ['Completed',jobs.filter(j=>j.status==='Completed').length]
];

for(const [label,count] of counts){
  const card=el('div',null,stats);
  card.className='stat';
  el('strong',String(count),card);
  el('small',label,card);
}

heading(p,'My Assigned Jobs');
renderJobCards(p,jobs);
  }
}

function jobList(title,jobs){
  requireAdmin();
  const p=panel();
  button(p,'← Dashboard',home);
  heading(p,title);
  if(title==='All Jobs') button(p,'Deleted Jobs',deletedJobs);
  el('p',jobs.length+' jobs',p);
  renderJobCards(p,jobs);
}

function renderJobCards(p,jobs){
  if(!jobs.length){
    el('p','No jobs to display.',p);
    return;
  }

  for(const j of jobs){
    const a=el('article',null,p);
    heading(a,j.job_number+' — '+j.job_name);
    el('p',j.address,a);
    el('small',j.status+' • '+j.progress+'%',a);

    const pr=el('progress',null,a);
    pr.max=100;
    pr.value=j.progress;

    button(a,'Open job',()=>detail(j.id));
  }
}
async function employeeAction(body){
 requireAdmin();
const {data:{session},error:sessionError}=await db.auth.getSession();
if(sessionError || !session?.access_token) throw Error('Please sign in again');
const {data,error}=await db.functions.invoke('manage-employees',{
  body,
  headers:{Authorization:'Bearer '+session.access_token}
});
 if(error){let detail;try{detail=await error.context?.json()}catch{}throw Error(detail?.error||error.message||'Employee management request failed');}
 if(!data?.success)throw Error(data?.error||'Employee management request failed');
 return data;
}
async function crew(){
  requireAdmin();
  const result=await employeeAction({action:'list'});
  const p=panel();
  heading(p,'Crew directory');
  button(p,'+ Add employee',employeeEditor);

  for(const r of result.employees){
    const a=el('article',null,p);
    heading(a,r.full_name);
    el('p',r.email+' - '+r.role,a);
    el('small',(r.active?'Active':'Inactive')+(r.must_change_password?' • Password change required':''),a);

    if(r.role==='technician'){
      const action=r.active?'deactivate':'reactivate';
      const label=r.active?'Deactivate employee':'Reactivate employee';

      button(a,label,async()=>{
        if(!window.confirm(label+': '+r.full_name+'?'))return;
        await employeeAction({
          action:action,
          employee_id:r.id
        });
        await crew();
        msg('Employee '+(action==='deactivate'?'deactivated':'reactivated')+' successfully.');
      });
    }
  }
}
function employeeEditor(){
 requireAdmin();const p=panel();heading(p,'Add employee');
 const name=field(p,'Full name'),email=field(p,'Email','email'),role=select(p,'Role',['technician','admin']),pw=field(p,'Temporary password','password'),confirm=field(p,'Confirm temporary password','password');
 name.maxLength=150;email.maxLength=254;pw.autocomplete=confirm.autocomplete='new-password';pw.minLength=confirm.minLength=12;pw.maxLength=confirm.maxLength=72;
 el('p','Use a unique temporary password and provide it privately to the employee. They must change it on first sign-in. Verify the email address before creating the account.',p);
 button(p,'Create employee',async()=>{
  if(!name.value.trim()||!email.value.trim()||!email.checkValidity())throw Error('Enter a valid name and email.');
  if(pw.value.length<12||new TextEncoder().encode(pw.value).length>72)throw Error('Use at least 12 characters and no more than 72 UTF-8 bytes.');
  if(pw.value!==confirm.value)throw Error('Passwords do not match.');
  if(!window.confirm('Create '+role.value+' account for '+email.value.trim()+'?'))return;
  await employeeAction({action:'create',full_name:name.value.trim(),email:email.value.trim(),role:role.value,password:pw.value});
  pw.value=confirm.value='';
  try{await crew();msg('Employee created successfully.')}catch(e){panel();msg('Employee created successfully, but the directory could not refresh. Open Crew to check the account.');}
 });
 button(p,'Cancel',crew);
}
async function editor(j, imported = null) {
  requireAdmin();

  const crew = await q(db.from('employees')
    .select('*')
    .eq('active', true)
    .eq('role', 'technician'));

  const assigned = j
    ? await q(db.from('job_assignments')
        .select('employee_id')
        .eq('job_id', j.id))
    : [];

  const p = panel();
  const values = j || imported || {};

  heading(p, j ? 'Edit job' :
    imported ? 'Review Imported Job' : 'Create job');

  if (imported && !j) {
    el('p', 'Verify all imported information before saving. Remove any confidential pricing or financial information.', p);
  }

  const num = field(p, 'Job number', 'text', values.job_number);
  const name = field(p, 'Job name', 'text', values.job_name);
  const customer = field(p, 'Customer', 'text', values.customer);
  const address = field(p, 'Address', 'text', values.address);
  
  
  let checklistInput = null;

  if (!j) {
    heading(p, imported
      ? 'Proposed Technician Checklist'
      : 'Technician Checklist');

    el('p', 'Add, edit, remove or reorder tasks before saving the job.', p);

    const phases = [
      'General',
      'Site Preparation',
      'Cable Installation',
      'Equipment Removal',
      'Equipment Installation',
      'Quality Control'
    ];

    const draft = (imported?.checklist || []).map(line => {
      const separator = line.indexOf('|');

      return {
        phase: separator >= 0
          ? line.slice(0, separator).trim()
          : 'General',
        task: separator >= 0
          ? line.slice(separator + 1).trim()
          : line.trim()
      };
    });

    checklistInput = el('textarea', null, p);
    checklistInput.hidden = true;
    checklistInput.style.display = 'none';

    for(const message of imported?.reviewWarnings || []) el('p','Admin review — '+message,p);
    const taskList = el('div', null, p);

    function syncChecklist() {
      checklistInput.value = draft
        .filter(item => item.task.trim())
        .map(item => item.phase + ' | ' + item.task.trim())
        .join('\n');
    }

    function renderChecklist() {
      taskList.replaceChildren();

      let currentPhase = null;

      draft.forEach((item, index) => {
        if (item.phase !== currentPhase) {
          const header = el('h3', item.phase, taskList);

          header.style.cssText =
            'background:#174d91;color:white;' +
            'padding:10px 12px;border-radius:8px;' +
            'margin:16px 0 8px;';

          currentPhase = item.phase;
        }

        const row = el('article', null, taskList);

        const description = field(
          row, 'Task', 'text', item.task
        );

        description.oninput = () => {
          item.task = description.value;
          syncChecklist();
        };

        const phasePicker = select(
          row, 'Installation phase', phases
        );

        phasePicker.value = item.phase;

        phasePicker.onchange = () => {
          item.phase = phasePicker.value;
          renderChecklist();
        };

        const actions = el('div', null, row);

        actions.style.cssText =
          'display:flex;flex-wrap:wrap;gap:8px;';

        function move(direction) {
          const destination = index + direction;

          if (destination < 0 ||
              destination >= draft.length) return;

          [draft[index], draft[destination]] =
            [draft[destination], draft[index]];

          renderChecklist();
        }

        const up = button(actions, '↑', () => move(-1));
        up.disabled = index === 0;

        const down = button(actions, '↓', () => move(1));
        down.disabled = index === draft.length - 1;

        danger(actions, 'Delete', () => {
          draft.splice(index, 1);
          renderChecklist();
        });
      });

      if (!draft.length) {
        el('p', 'No checklist tasks added.', taskList);
      }

      syncChecklist();
    }

    heading(p, 'Add Checklist Task');

    const newPhase = select(
      p, 'Installation phase', phases
    );

    const newTask = field(p, 'New task');

    button(p, 'Add task', () => {
      if (!newTask.value.trim()) return;

      draft.push({
        phase: newPhase.value,
        task: newTask.value.trim()
      });

      newTask.value = '';
      renderChecklist();
    });

    renderChecklist();
  }



 const scope = field(p, 'Scope of work', 'textarea', values.scope_of_work);
  const due = field(p, 'Due date', 'date', values.due_date);

  heading(p, 'Assign technicians');

  const checks = crew.map(c => {
    const l = el('label', null, p);
    const x = el('input', null, l);
    x.type = 'checkbox';
    x.style.width = 'auto';
    x.checked = assigned.some(a => a.employee_id === c.id);
    l.append(document.createTextNode(c.full_name));
    return [c.id, x];
  });

  const files = field(p, 'Attach work orders or maps', 'file');
  files.multiple = true;

  if (imported && !j) {
    el('p', 'Only attach documents approved for technician access. The original imported PDF is not automatically attached.', p);
  }

  let saving = false;
  const attachmentAttempts = new WeakMap();
  let retainedFiles = null;
  files.addEventListener('change', () => { retainedFiles = null; });
  const originallyNew = !j;

  button(p, 'Save job', async () => {
    requireAdmin();

    if (saving) return;

    if (!num.value.trim() || !name.value.trim()) {
      throw Error('Job number and name required');
    }

    if (imported && originallyNew &&
        !window.confirm('Confirm that all job information and selected attachments are approved for technician access.')) {
      return;
    }

    saving = true;
    const selectedFiles = retainedFiles || (retainedFiles = Array.from(files.files));
    files.disabled = true;
    let stage = 'job information';

    try {
      const data = {
        job_number: num.value.trim(),
        job_name: name.value.trim(),
        customer: customer.value,
        address: address.value,
        scope_of_work: scope.value,
        due_date: due.value || null
      };

      const saved = await q(j
        ? db.from('jobs').update(data).eq('id', j.id).is('deleted_at',null).select().single()
        : db.from('jobs').insert(data).select().single());

      j = saved;

      
      stage = 'checklist';
      // Save approved phased technician checklist
      if (checklistInput) {
        const tasks = checklistInput.value
          .split(/\r?\n/)
          .map(line => line.trim())
          .filter(Boolean)
          .map(line => {
            const separator = line.indexOf('|');

            return {
              phase: separator >= 0
                ? line.slice(0, separator).trim() || 'General'
                : 'General',

              task: separator >= 0
                ? line.slice(separator + 1).trim()
                : line
            };
          })
          .filter(item => item.task);

        const existing = await q(
          db.from('job_checklists')
            .select('task, phase, sort_order')
            .eq('job_id', j.id)
        );

        let position = Math.max(
          0, ...existing.map(t => t.sort_order || 0)
        );

        const seen = new Set(existing.map(t =>
          JSON.stringify([t.phase, t.task])
        ));

        const pending = [];

        for (const item of tasks) {
          const key = JSON.stringify([
            item.phase, item.task
          ]);

          if (seen.has(key)) continue;

          seen.add(key);

          pending.push({
            job_id: j.id,
            task: item.task,
            phase: item.phase,
            sort_order: ++position
          });
        }

        if (pending.length) {
          await q(
            db.from('job_checklists').insert(pending)
          );
        }
      }


      stage = 'document uploads';
      for (const f of selectedFiles) {
        let attempt = attachmentAttempts.get(f);
        if (!attempt) {
          const documentId = crypto.randomUUID();
          attempt = {
            id: documentId,
            path: j.id + '/' + documentId + '-' +
              f.name.replace(/[^a-zA-Z0-9._-]/g, '_')
          };
          attachmentAttempts.set(f, attempt);
        }
        await uploadJobDocumentRetrySafe(j.id, f, attempt);
      }

      stage = 'technician assignments';

      for (const [id, x] of checks) {
        const was = assigned.some(a => a.employee_id === id);

        if (x.checked && !was) {
          await q(db.from('job_assignments')
            .upsert({job_id: j.id, employee_id: id}));
          assigned.push({employee_id: id});
        }

        if (!x.checked && was) {
          await q(db.from('job_assignments')
            .delete()
            .eq('job_id', j.id)
            .eq('employee_id', id));

          assigned.splice(
            assigned.findIndex(a => a.employee_id === id), 1);
        }
      }


      stage = 'job display';
      await detail(j.id);

    } catch (error) {
      throw Error('Save could not be confirmed during ' + stage +
        '. Some changes may already be saved. ' +
        (j ? 'Keep this editor open and retain the same selected files when retrying. ' :
          'Check Manage Jobs for the job number before trying to create it again. ') +
        (error.message || String(error)));
    } finally {
      files.disabled = false;
      saving = false;
    }
  });
}
// Retry the same document using a stable ID and storage path within this editor.
async function uploadJobDocumentRetrySafe(jobId, file, attempt) {
  requireAdmin();
  const existing = await q(db.from('job_documents')
    .select('id,file_path').eq('id', attempt.id)
    .eq('job_id', jobId).maybeSingle());
  if (existing) {
    if (existing.file_path !== attempt.path) {
      throw Error('Document changed. Review the job before retrying.');
    }
    return;
  }
  await q(db.storage.from('job-documents')
    .upload(attempt.path, file, {upsert: true}));
  await q(db.from('job_documents').upsert({
    id: attempt.id,
    job_id: jobId,
    uploaded_by: user.id,
    file_path: attempt.path,
    file_name: file.name,
    document_type: file.type || 'document'
  }, {onConflict: 'id', ignoreDuplicates: true}));
  const confirmed = await q(db.from('job_documents')
    .select('id,file_path').eq('id', attempt.id)
    .eq('job_id', jobId).single());
  if (confirmed.file_path !== attempt.path) {
    throw Error('Document confirmation failed. Review the job before retrying.');
  }
}

async function upload(id,f,photo,category,notes){const bucket=photo?'job-photos':'job-documents',path=id+'/'+crypto.randomUUID()+'-'+f.name.replace(/[^a-zA-Z0-9._-]/g,'_');await q(db.storage.from(bucket).upload(path,f));try{await q(db.from(photo?'job_photos':'job_documents').insert(photo?{job_id:id,uploaded_by:user.id,file_path:path,category,notes,review_status:'Pending'}:{job_id:id,uploaded_by:user.id,file_path:path,file_name:f.name,document_type:f.type||'document'}))}catch(e){throw Error('File uploaded but metadata failed: '+e.message+'; administrator may need to remove orphan file.')}}

function requireAdmin(){if(!admin()||!profile.active||profile.must_change_password)throw Error('Administrator access required.');}
async function removeStored(bucket,path){await q(db.storage.from(bucket).remove([path]));}
async function deleteAttachment(id,row,photo){
 requireAdmin();const table=photo?'job_photos':'job_documents',bucket=photo?'job-photos':'job-documents';
 if(!window.confirm('Permanently delete '+(photo?'this photo':row.file_name)+'? This cannot be undone.'))return;
 await q(db.from(table).delete().eq('id',row.id).eq('job_id',id).eq('file_path',row.file_path).select('id').single());
 let warning='';try{await removeStored(bucket,row.file_path)}catch(e){warning='Record deleted, but stored file cleanup failed. Contact administrator. Path: '+row.file_path;}
 await detail(id);msg(warning||'Deleted successfully.');
}
async function replaceDocument(id,row,file){
 requireAdmin();if(!file)throw Error('Choose a replacement file first.');
 if(!window.confirm('Replace '+row.file_name+' with '+file.name+'? The old file will be removed.'))return;
 const bucket='job-documents',path=id+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
 await q(db.storage.from(bucket).upload(path,file));
 try{await q(db.from('job_documents').update({file_path:path,file_name:file.name,document_type:file.type||'document',uploaded_by:user.id}).eq('id',row.id).eq('job_id',id).eq('file_path',row.file_path).select('id').single());}
 catch(e){throw Error('Replacement could not be confirmed. Original file was not removed. Check document list before retrying. New file may require cleanup: '+path+'; '+e.message);}
 let warning='';try{await removeStored(bucket,row.file_path)}catch(e){warning='Document replaced, but old file cleanup failed. Contact administrator. Path: '+row.file_path;}
 await detail(id);msg(warning||'Document replaced successfully.');
}
function danger(p,t,f){const b=button(p,t,f);b.className='danger';return b;}

async function openFile(bucket,path){const r=await q(db.storage.from(bucket).createSignedUrl(path,120));location.href=r.signedUrl}
async function detail(id, section = 'overview') {
  const j = await q(db.from('jobs').select('*').eq('id', id).is('deleted_at',null).single());

  const [docs, photos, tasks, comments] = await Promise.all(
    ['job_documents', 'job_photos', 'job_checklists', 'job_comments']
      .map(t => q(db.from(t).select('*').eq('job_id', id)))
  );

  const p = panel();

  if (section === 'overview') {
    button(p, '← Jobs', home);
  } else {
    button(p, '← Job overview', () => detail(id));
  }

  const header = el('div', null, p);
  header.style.cssText = 'background:#174d91;color:white;padding:20px;border-radius:14px;margin:12px 0;';

  const name = el('h2', j.job_name, header);
  name.style.color = 'white';

  el('p', j.job_number + ' • ' + j.status, header);
  el('p', (j.customer || '') + '\n' + (j.address || ''), header);
  el('p', 'Due: ' + (j.due_date || 'Not set'), header);

  const progress = Math.max(0, Math.min(100, Number(j.progress) || 0));

  const track = el('div', null, header);
  track.style.cssText = 'height:10px;background:rgba(255,255,255,.25);border-radius:10px;overflow:hidden;';

  const fill = el('div', null, track);
  fill.style.cssText = 'height:100%;background:#ffffff;border-radius:10px;width:' + progress + '%;';

  el('p', progress + '% complete', header);

  if (section === 'overview') {
    if (admin()) {
      button(p, 'Edit / assign', () => editor(j));
    }

    const grid = el('div', null, p);
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0;';

    const tiles = [
      ['📋', 'Scope of Work', 'scope', 'View installation requirements'],
      ['📁', 'Documents & Site Layout', 'documents', docs.length + ' files'],
      ['☑️', 'Checklist', 'checklist', tasks.filter(t => t.completed).length + ' of ' + tasks.length + ' complete'],
      ['📷', 'Progress Photos', 'photos', photos.length + ' photos'],
      ['📍', 'Directions', 'directions', 'Navigate to job site'],
      ['💬', 'Job Comments', 'comments', comments.length + ' comments']
    ];

    for (const [symbol, label, target, subtitle] of tiles) {
      const tile = button(grid, '', () => detail(id, target));

      tile.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:white;color:#174d91;border:1px solid #dbe5f0;border-radius:14px;padding:18px 8px;min-height:130px;width:100%;text-align:center;white-space:normal;box-shadow:0 2px 6px rgba(0,0,0,.05);';

      const icon = el('span', symbol, tile);
      icon.style.fontSize = '30px';

      const title = el('strong', label, tile);
      title.style.fontSize = '15px';

      const description = el('small', subtitle, tile);
      description.style.color = '#64748b';
    }

    heading(p, 'Job Progress');

    const pr = field(p, 'Percent complete', 'number', progress);
    pr.min = 0;
    pr.max = 100;

    button(p, 'Update progress', async () => {
      const n = Number(pr.value);

      if (pr.value === '' || !Number.isInteger(n) || n < 0 || n > 100) {
        throw Error('Enter 0–100');
      }

      await q(db.rpc('update_job_progress', {
        target_job: id,
        new_progress: n
      }));

      await detail(id);
    });

    if (admin()) {
      button(p, 'Approve / complete job', async () => {
        await q(db.from('jobs')
          .update({ status: 'Completed', progress: 100 })
          .eq('id', id));

        await detail(id);
      });
      const actions = el('article',null,p);
      heading(actions,'Administrator actions');
      danger(actions,'Delete job',()=>changeJobVisibility(j,false));
    }

    return;
  }

  if (section === 'scope') {
    heading(p, 'Scope of Work');
    const scope = el('p', j.scope_of_work || 'No scope provided.', p);
    scope.style.whiteSpace = 'pre-wrap';
    return;
  }

  if (section === 'documents') {
    heading(p, 'Documents & Site Layout');

    if (!docs.length) {
      el('p', 'No documents uploaded.', p);
    }

    for (const d of docs) {
      const a = el('article', null, p);

      button(a, d.file_name, () =>
        openFile('job-documents', d.file_path)
      );

      if (admin()) {
        const actions = el('div', null, a);
        actions.className = 'attachment-actions';

        button(actions, 'Replace document', async () => {
          const r = el('div', null, a);
          const file = field(r, 'Choose replacement file', 'file');

          button(r, 'Confirm replacement', () =>
            replaceDocument(id, d, file.files[0])
          );

          button(r, 'Cancel', () => {
            r.remove();
            actions.hidden = false;
          });

          actions.hidden = true;
        });

        danger(actions, 'Delete document', () =>
          deleteAttachment(id, d, false)
        );
      }
    }

    return;
  }

  
  if (section === 'checklist') {
    heading(p, 'Technician Checklist');

    const ordered = [...tasks].sort((a, b) =>
      (a.sort_order || Number.MAX_SAFE_INTEGER) -
      (b.sort_order || Number.MAX_SAFE_INTEGER) ||
      a.id.localeCompare(b.id)
    );

    const completed = tasks.filter(t => t.completed).length;
    const percent = tasks.length
      ? Math.round(completed / tasks.length * 100)
      : 0;

    el('strong', percent + '% Checklist Complete', p);

    const bar = el('progress', null, p);
    bar.max = 100;
    bar.value = percent;
    bar.style.width = '100%';

    el('p', completed + ' of ' + tasks.length +
      ' tasks complete', p);

    let currentPhase = null;

    for (const t of ordered) {
      const phase = t.phase || 'General';

      if (phase !== currentPhase) {
        const header = el('h3', phase, p);
        header.style.cssText =
          'background:#174d91;color:white;' +
          'padding:10px 12px;border-radius:8px;' +
          'margin:18px 0 6px;';

        currentPhase = phase;
      }

      const row = el('label', null, p);

      row.style.cssText =
        'display:flex;align-items:center;gap:12px;' +
        'padding:12px 6px;border-bottom:1px solid #dbe5f0;' +
        'margin:0;cursor:pointer;';

      const check = el('input', null, row);
      check.type = 'checkbox';
      check.checked = t.completed;
      check.disabled = j.status === 'Completed';
      check.style.cssText =
        'width:22px;height:22px;flex-shrink:0;' +
        'accent-color:#174d91;margin:0;';

      const label = el('span', t.task, row);

      if (t.completed) {
        label.style.textDecoration = 'line-through';
        label.style.color = '#64748b';
      }

      check.onchange = async () => {
        check.disabled = true;

        try {
          await q(db.rpc('complete_task', {
            target_task: t.id,
            task_done: check.checked
          }));

          await detail(id, 'checklist');

        } catch (error) {
          check.checked = t.completed;
          check.disabled = j.status === 'Completed';
          fail(error);
        }
     
      };

      // Administrator task management
      if (admin() && j.status !== 'Completed') {
        const actions = el('div', null, p);

        
        actions.style.cssText =
          'display:flex;flex-wrap:wrap;gap:8px;' +
          'margin:4px 0 12px 34px;';

        const index = ordered.findIndex(
          item => item.id === t.id
        );

        async function moveTask(direction) {
          requireAdmin();

          const destination = index + direction;

          if (destination < 0 ||
              destination >= ordered.length) return;

          const reordered = ordered.map(
            item => item.id
          );

          [reordered[index], reordered[destination]] =
            [reordered[destination], reordered[index]];

          
          await q(db.rpc('reorder_checklist_safe', {
            target_job: id,
            expected_ids: ordered.map(item => item.id),
            ordered_ids: reordered
          }));

          await detail(id, 'checklist');
        }

        const up = button(actions, '↑', () =>
          moveTask(-1)
        );

        up.disabled = index === 0;
        up.title = 'Move task up';
        up.setAttribute('aria-label', 'Move task up');

        const down = button(actions, '↓', () =>
          moveTask(1)
        );

        down.disabled = index === ordered.length - 1;
        down.title = 'Move task down';
        down.setAttribute('aria-label', 'Move task down');


        button(actions, 'Edit', async () => {
          requireAdmin();

          const revised = window.prompt(
            'Edit checklist task:', t.task
          );

          if (revised === null || !revised.trim()) return;

          if (revised.trim() === t.task) return;

          if (t.completed) {
            throw Error('Uncheck the completed task before editing.');
          }

          
          
          await q(db.rpc('edit_checklist_task_safe', {
            target_job: id,
            target_task: t.id,
            expected_task: t.task,
            revised_task: revised.trim()
          }));


          await detail(id, 'checklist');
        });

        danger(actions, 'Delete', async () => {
          requireAdmin();

          if (t.completed) {
            throw Error('Completed tasks cannot be deleted.');
          }

          if (!window.confirm(
            'Permanently delete this task?\n\n' + t.task
          )) return;

         
          await q(db.rpc('delete_checklist_task_safe', {
            target_job: id,
            target_task: t.id,
            expected_task: t.task
          }));


          await detail(id, 'checklist');
        });
      }
    }


    if (!tasks.length) {
      el('p', 'No checklist tasks assigned.', p);
    }

    if (admin() && j.status !== 'Completed') {
      heading(p, 'Add Checklist Task');

      const phase = select(p, 'Installation phase', [
        'General',
        'Site Preparation',
        'Cable Installation',
        'Equipment Removal',
        'Equipment Installation',
        'Quality Control'
      ]);

      const task = field(p, 'New task');

      button(p, 'Add task', async () => {
        requireAdmin();

        if (!task.value.trim()) return;

        const position = Math.max(
          0, ...tasks.map(t => t.sort_order || 0)
        ) + 1;

        await q(db.from('job_checklists').insert({
          job_id: id,
          task: task.value.trim(),
          phase: phase.value,
          sort_order: position
        }));

        await detail(id, 'checklist');
      });
    }

    return;
  }


  if (section === 'photos') {
    heading(p, 'Progress Photos');

    const cat = select(p, 'Category', [
      'Before', 'During', 'After', 'Quality control'
    ]);

    const notes = field(p, 'Photo notes');
    const f = field(p, 'Choose photos', 'file');

    f.accept = 'image/*';
    f.multiple = true;

    button(p, 'Upload photos', async () => {
      if (!f.files.length) throw Error('Choose photos first.');

      for (const file of f.files) {
        await upload(id, file, true, cat.value, notes.value);
      }

      await detail(id, 'photos');
    });

    for (const ph of photos) {
      const a = el('article', null, p);

      el('p', ph.category + ' • ' + ph.review_status +
        '\n' + (ph.notes || '') +
        '\n' + (ph.review_notes || ''), a);

      button(a, 'View photo', () =>
        openFile('job-photos', ph.file_path)
      );

      if (admin()) {
        danger(a, 'Delete photo', () =>
          deleteAttachment(id, ph, true)
        );

        const n = field(a, 'Review notes', 'text', ph.review_notes);

        for (const status of ['Approved', 'Rejected']) {
          button(a, status, async () => {
            await q(db.from('job_photos')
              .update({
                review_status: status,
                review_notes: n.value
              })
              .eq('id', ph.id));

            await detail(id, 'photos');
          });
        }
      }
    }

    return;
  }

  if (section === 'directions') {
    heading(p, 'Directions');

    const address = (j.address || '').trim();

    if (!address) {
      el('p', 'No job address has been entered.', p);
      return;
    }

    el('p', address, p);

    button(p, 'Open Google Maps', () => {
      window.open(
        'https://www.google.com/maps/dir/?api=1&destination=' +
        encodeURIComponent(address),
        '_blank',
        'noopener,noreferrer'
      );
    });

    button(p, 'Open Apple Maps', () => {
      window.open(
        'https://maps.apple.com/?daddr=' +
        encodeURIComponent(address) + '&dirflg=d',
        '_blank',
        'noopener,noreferrer'
      );
    });

    return;
  }

  if (section === 'comments') {
    heading(p, 'Job Comments');

    for (const c of comments) {
      el('p', new Date(c.created_at).toLocaleString() +
        '\n' + c.comment, p);
    }

    jobCommentEditor(p, id, user.id);

    return;
  }
}
function parseWorkOrder(text, fileName = '') {
  const lines = text.split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  function readField(pattern) {
    for (const line of lines) {
      const match = line.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    return '';
  }

  const result = {
    job_number: readField(
      /^(?:work order|job|quote|estimate)\s*(?:number|no\.?|#)\s*:?\s+(.+)$/i
    ),
    job_name: readField(
      /^(?:job name|project name|project|job title)\s*:\s*(.+)$/i
    ),
    customer: readField(
      /^(?:customer|client)\s*:\s*(.+)$/i
    ),
    address: readField(
      /^(?:site address|job address|service address)\s*:\s*(.+)$/i
    ),
    scope_of_work: '',
    due_date: ''
  };

  const addressIndex = lines.findIndex(
    line => /^ADDRESS$/i.test(line)
  );

  if (addressIndex >= 0) {
    if (!result.customer) {
      result.customer = lines[addressIndex + 1] || '';
    }

    if (!result.address) {
      const street = lines[addressIndex + 2] || '';
      const city = lines[addressIndex + 3] || '';

      if (/^\d+\s/.test(street) &&
          /\b\d{5}(?:-\d{4})?$/.test(city)) {
        result.address = street + ', ' + city;
      }
    }
  }

      // Remove blank placeholders
    if (!/[a-z0-9]/i.test(result.job_number || '')) {
      result.job_number = '';
    }

    // Recognize alternate project titles
    if (!result.job_name) {
      const index = lines.findIndex(line =>
        /^installation work order$/i.test(line)
      );

      if (index >= 0) {
        result.job_name = lines[index + 1] || '';
      }
    }

    // Recognize prime contractor
    if (!result.customer) {
      result.customer = readField(
        /^prime\s*:\s*(.+)$/i
      );
    }

    // Recognize multiline job site address
    if (!result.address) {
      const index = lines.findIndex(line =>
        /^job site\b/i.test(line)
      );

      if (index >= 0) {
        const street = lines[index + 1] || '';
        const city = lines[index + 2] || '';

        if (/^\d+\s/.test(street) &&
            /\b\d{5}(?:-\d{4})?$/.test(city)) {
          result.address = street + ', ' + city;
        }
      }
    }

    // Recognize alternate scope heading
    if (!result.scope_of_work) {
      const index = lines.findIndex(line =>
        /^scope at a glance\s*:?$/i.test(line)
      );

      if (index >= 0) {
        const scope = [];

        for (let i = index + 1; i < lines.length; i++) {
          if (/^(scope boundary|technician field copy)/i.test(lines[i])) {
            break;
          }

          if (!/^\[\s*\]/.test(lines[i])) break;

          scope.push(
            lines[i].replace(/^\[\s*\]\s*/, '- ')
          );
        }

        result.scope_of_work = scope.join('\n');
      }
    }
   // Recognize additional work order formats
  if (!result.job_name) {
    result.job_name = readField(
      /^Site Name:\s*(.+?)(?:\s+Revision Date:.*)?$/i
    );
  }

  if (!result.customer) {
    const company = lines.find(line =>
     /^Advantage\s+Technology\b/i.test(line)
    );

    if (company) {
      result.customer = 'Advantage Technology';
    }
  }

  if (!result.scope_of_work) {
    const start = lines.findIndex(line =>
      /^General Description\s*$/i.test(line)
    );

    if (start >= 0) {
      const description = [];

      for (let i = start + 1; i < lines.length; i++) {
        if (/^(Communications Closets|Scope of Work|Notes:)/i.test(lines[i])) {
          break;
        }

        description.push(lines[i]);
      }

      result.scope_of_work = description.join(' ');
    }
  }
  // Recognize C&E quote installation sections
  if (!result.scope_of_work) {
    const sections = [];
    let current = null;

    for (const line of lines) {
      if (/^Installation of:\s*$/i.test(line)) {
        current = [];
        sections.push(current);
        continue;
      }

      if (/^(Services|Subtotal|Total|Tax|Balance Due)\b/i.test(line) ||
          /^\d[\d,.]*\s+[\d,.]+\s+[\d,.]+$/.test(line) ||
          /[$£€]|\b(price|rate|amount|cost)\b/i.test(line)) {
        current = null;
        continue;
      }

      if (current !== null) {
        current.push(line);
      }
    }

    result.scope_of_work = sections
      .filter(section => section.length > 0)
      .map(section => section.join('\n'))
      .join('\n\n');
  }
    // Use filename when job name is missing
  if (!result.job_name && fileName) {
    result.job_name = fileName
      .replace(/\.pdf$/i, '')
      .replace(/^quote[\s_-]*\d+/i, '')
      .replace(/[._-]\d{6,8}$/, '')
      .replace(/[._-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

// Recognize job site addresses near the end of quotes
if (!result.address) {
  for (let i = lines.length - 2; i >= 0; i--) {
    const street = lines[i];
    const city = lines[i + 1];

    if (
      /^\d+\s+.+\b(?:St|Street|Rd|Road|Ave|Avenue|Dr|Drive|Ln|Lane|Blvd|Boulevard|Way|Pike)\.?\s*$/i.test(street) &&
      /^[A-Za-z][A-Za-z .'-]+,\s*[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?$/i.test(city) &&
      !/Barboursville,\s*WV/i.test(city)
    ) {
      result.address = street + ', ' + city;
      break;
    }
  }
}

// Recognize complete installation quotes
if (!result.scope_of_work) {
  const scope = [];

  if (lines.some(line => /^Complete Installation$/i.test(line))) {
    scope.push('Complete installation of quoted equipment.');

    for (const line of lines) {
      const match = line.match(
        /^(\d+)\s*[-–]?\s*(Doors?|Cameras?)$/i
      );

      if (match) {
        scope.push('- Install ' + match[1] + ' ' +
          match[2].toLowerCase() + '.');
      }
    }

    result.scope_of_work = scope.join('\n');
  }
}


  return result;
}

async function extractPDFText(file) {
  if (!file || !/\.pdf$/i.test(file.name)) {
    throw new Error('Please select a PDF file.');
  }

  const pdfjs = await window.loadPDFJS();
  const data = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data });

  try {
    const pdf = await loadingTask.promise;
    const pages = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();

      const text = content.items
        .map(item => (item.str || '') +
          (item.hasEOL ? '\n' : ' '))
        .join('');

      pages.push(text);
    }

    return pages.join('\n\n').trim();

  } finally {
    try {
      await loadingTask.destroy();
    } catch (cleanupError) {
      console.warn('PDF cleanup failed:', cleanupError);
    }
  }
}



function importWorkOrder() {
  requireAdmin();

  const p = panel();

  button(p, '← Dashboard', home);
  heading(p, 'Import Job Package');

  el('p', 'Select one or more PDF documents, including quotes, scope of work, materials lists and site drawings.', p);

  const picker = el('input', null, p);
  picker.type = 'file';
  picker.accept = '.pdf,application/pdf';
  picker.multiple = true;

  const status = el('p', '', p);
  const documents = el('div', null, p);

  const preview = el('textarea', null, p);
  preview.rows = 18;
  preview.style.width = '100%';
  preview.readOnly = true;
  preview.hidden = true;

  let busy = false;
  let extracted = [];

  const review = button(p, 'Review Imported Job', async () => {
    requireAdmin();

    if (busy || !extracted.length) return;

    const primary = extracted.find(d =>
      /scope of work|installation work order/i.test(d.text)
    ) || extracted.find(d =>
      /\bquote\s*#/i.test(d.text)
    ) || extracted[0];

    const imported = parseWorkOrder(
      primary.text,
      primary.name
    );

    // Find site address in supporting documents
    if (!imported.address && imported.job_name) {
      const site = imported.job_name.trim().toLowerCase();
      const candidates = new Set();

      for (const doc of extracted) {
        const text = doc.text.replace(/\s+/g, ' ');
        const lower = text.toLowerCase();
        let position = lower.indexOf(site);

        while (position !== -1) {
          const nearby = text.slice(
            position + site.length,
            position + site.length + 180
          );

          const match = nearby.match(
            /\b(\d{1,6}\s+[A-Za-z0-9 .'-]+?\s+(?:Street|St|Road|Rd|Avenue|Ave|Drive|Dr|Lane|Ln|Boulevard|Blvd|Way|Pike)\.?)\s*,?\s+([A-Za-z .'-]+,\s*[A-Z]{2}\s+\d{5})\b/i
          );

          if (match) {
            candidates.add(match[1] + ', ' + match[2]);
          }

          position = lower.indexOf(
            site, position + site.length
          );
        }
      }

      if (candidates.size === 1) {
        imported.address = [...candidates][0];
      }
    }


  
    const proposal=fieldOpsScope(extracted);
    imported.checklist=proposal.checklist;
    imported.reviewWarnings=proposal.warnings;
    if(proposal.notes.length) imported.scope_of_work=[imported.scope_of_work,'Special instructions',...proposal.notes].filter(Boolean).join('\n');
    await editor(null, imported);
  });

  review.hidden = true;

  picker.onchange = () => {
    extracted = [];
    preview.value = '';
    preview.hidden = true;
    review.hidden = true;
    documents.replaceChildren();
    status.textContent =
      picker.files.length + ' PDF document(s) selected.';
  };

  button(p, 'Extract PDF Information', async () => {
    requireAdmin();

    if (busy) return;

    const files = Array.from(picker.files);

    extracted = [];
    review.hidden = true;
    preview.hidden = true;
    preview.value = '';
    documents.replaceChildren();

    if (!files.length) {
      status.textContent = 'Please select PDF documents.';
      return;
    }

    if (files.length > 10) {
      status.textContent = 'Select no more than 10 PDFs.';
      return;
    }

    if (files.some(f => f.size > 20 * 1024 * 1024)) {
      status.textContent = 'Each PDF must be under 20 MB.';
      return;
    }

    busy = true;
    picker.disabled = true;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        status.textContent =
          'Reading document ' + (i + 1) +
          ' of ' + files.length + '...';

        const text = await extractPDFText(file);

        if (!text.trim()) {
          throw Error(
            'No readable text found in ' + file.name
          );
        }

        extracted.push({
          name: file.name,
          text: text
        });

        el('p', '✓ ' + file.name, documents);
      }

      preview.value = extracted.map(d =>
        'DOCUMENT: ' + d.name + '\n\n' + d.text
      ).join('\n\n--------------------\n\n');

      preview.hidden = false;
      review.hidden = false;

      status.textContent =
        extracted.length +
        ' PDF document(s) extracted successfully.';

    } catch (error) {
      extracted = [];
      review.hidden = true;
      preview.hidden = true;
      status.textContent =
        'Import failed: ' + error.message;
    } finally {
      busy = false;
      picker.disabled = false;
    }
  });
}

start().catch(e=>{login();fail(e)});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
function jobCommentEditor(p, id, owner) {
  const key = 'fieldops:comment:v1:' + owner + ':' + id;
  const box = field(p, 'Add comment', 'textarea');
  const status = el('small', '', p);
  status.style.display = 'block';
  const warning = 'Draft storage unavailable. Copy your note before leaving.';
  let saved = null, ready = true;
  try {
    saved = localStorage.getItem(key);
    box.value = saved || '';
    status.textContent = saved === null
      ? 'Drafts save on this device until posted or erased.'
      : 'Draft restored from this device. Not posted.';
  } catch {
    ready = false;
    status.textContent = warning;
  }

  function save() {
    if (!ready || user?.id !== owner) return;
    try {
      if (localStorage.getItem(key) !== saved) {
        status.textContent = 'Draft changed in another window. Copy your text before reopening this job.';
        return;
      }
      const value = box.value || null;
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      saved = value;
      status.textContent = value === null ? 'Draft cleared.' : 'Draft saved on this device. Not posted.';
    } catch {
      status.textContent = warning;
    }
  }
  box.oninput = save;

  button(p, 'Post comment', async () => {
    const text = box.value;
    if (!text.trim() || user?.id !== owner) return;
    box.readOnly = true;
    try {
      await q(db.from('job_comments').insert({
        job_id: id, employee_id: owner, comment: text.trim()
      }));
    } finally {
      box.readOnly = false;
    }
    let cleanupFailed = false;
    try {
      if (saved === text && localStorage.getItem(key) === text) {
        localStorage.removeItem(key);
        saved = null;
      }
    } catch { cleanupFailed = true; }
    box.value = '';
    status.textContent = 'Comment posted.';
    if (!p.isConnected || user?.id !== owner) return;
    try { await detail(id, 'comments'); }
    catch { msg('Comment posted. Reopen the job to refresh comments.'); return; }
    if (cleanupFailed) msg('Comment posted. An old draft may still appear on this device.');
  });
}

async function deletedJobs() {
  requireAdmin();
  const jobs = await q(db.from('jobs')
    .select('id,job_number,job_name,status,deleted_at')
    .not('deleted_at','is',null).order('deleted_at',{ascending:false}));
  requireAdmin();
  const p = panel();
  button(p,'Dashboard',home);
  heading(p,'Deleted Jobs');
  el('p',jobs.length ? 'Restoring a job returns it to its previous status and crew.' : 'No deleted jobs.',p);
  for (const j of jobs) {
    const card = el('article',null,p);
    heading(card,j.job_number+' - '+j.job_name);
    el('p',j.status+' | Deleted '+new Date(j.deleted_at).toLocaleString(),card);
    button(card,'Restore job',()=>changeJobVisibility(j,true));
  }
}

async function changeJobVisibility(j,restore) {
  requireAdmin();
  const title = j.job_number+' - '+j.job_name;
  const prompt = restore
    ? 'Restore '+title+'? Previously assigned technicians will regain access.'
    : 'Move '+title+' to Deleted Jobs? This hides the job from the crew and removes it from dashboard counts. Administrators can restore it with its files, comments, tasks and assignments.';
  if (!window.confirm(prompt)) return;
  requireAdmin();
  const patch = restore ? {deleted_at:null,deleted_by:null}
    : {deleted_at:new Date().toISOString(),deleted_by:user.id};
  let req = db.from('jobs').update(patch).eq('id',j.id).eq('job_number',j.job_number).eq('job_name',j.job_name);
  req = restore ? req.eq('deleted_at',j.deleted_at) : req.is('deleted_at',null);
  const changed = await q(req.select('id').maybeSingle());
  if (!changed) throw Error('Job changed or access denied. Refresh and check the job before retrying.');
  await home();
  msg(title+(restore?' restored.':' moved to Deleted Jobs.'));
}
