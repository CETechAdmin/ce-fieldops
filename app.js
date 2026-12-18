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
    tile('\u{1F4CA}','Reports',reports);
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
          .eq('id', id).is('deleted_at',null).select('id').single());
        try { await jobReport(id,'completion'); }
        catch (e) { await detail(id); msg('Job completed. Reopen Reports to retry. '+e.message); }
      });
      button(p,j.status==='Completed'?'Completion report':'Progress report',()=>jobReport(id,j.status==='Completed'?'completion':'progress'));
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

const reportTypes = {
  completion: ['Job Completion Reports','Completed jobs, crew, checklist, notes and photos'],
  progress: ['Job Progress Reports','Reported progress and work still open'],
  qc: ['Quality Control Reports','Photo reviews, rejected items and outstanding tasks'],
  archive: ['Download Job Archive','PDF, job records and all saved attachments in a ZIP']
};
function reportGuard(owner) {
  requireAdmin();
  if (owner !== user.id) throw Error('Account changed. Reopen Reports.');
}
function reports() {
  requireAdmin();
  const p=panel();
  button(p,'Dashboard',home).className='secondary';
  heading(p,'Reports');
  const grid=el('div',null,p);
  grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px';
  for (const [mode,[title,desc]] of Object.entries(reportTypes)) {
    const b=button(grid,null,()=>reportList(mode));
    b.style.cssText='background:#f1f6ff;color:#153456;border:1px solid #cddff8;text-align:left;padding:18px;margin:0';
    el('strong',title,b).style.color='#124fab';
    el('small',desc,b).style.cssText='display:block;margin-top:8px;line-height:1.5';
  }
  el('p','Administrator use only. Reports reflect the latest saved records. Check for internal notes before sharing.',p);
}
async function reportRows(table,build) {
  const all=[];
  for(let i=0;;i+=500){
    const batch=await q(build(db.from(table)).order('id').range(i,i+499));
    all.push(...batch);
    if(batch.length<500)return all;
  }
}
async function reportList(mode) {
  requireAdmin();
  const owner=user.id;
  const jobs=await reportRows('jobs',t=>t.select('id,job_name,job_number,customer,status,progress,created_at').is('deleted_at',null));
  reportGuard(owner);
  const p=panel();
  button(p,'Reports',reports).className='secondary';
  heading(p,reportTypes[mode][0]);
  const search=field(p,'Search by job number, name or customer','search');
  const list=el('div',null,p);
  jobs.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
  function render(){
    list.replaceChildren();
    const matches=jobs.filter(j=>(mode!=='completion'||j.status==='Completed')&&
      [j.job_number,j.job_name,j.customer].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()));
    el('small',matches.length+' matching jobs',list);
    for(const job of matches){
      const a=el('article',null,list);
      heading(a,job.job_number+' - '+job.job_name);
      el('p',[job.customer,job.status,job.progress+'%'].filter(Boolean).join('  |  '),a);
      button(a,mode==='archive'?'Review archive':'View report',()=>jobReport(job.id,mode));
    }
  }
  search.oninput=render;render();
}
function reportDate(v){
  if(!v)return 'Not recorded';
  if(/^\d{4}-\d\d-\d\d$/.test(v))return v;
  return new Date(v).toLocaleString('en-US',{timeZone:'America/New_York',timeZoneName:'short'});
}
async function reportData(id,owner) {
  reportGuard(owner);
  const job=await q(db.from('jobs').select('*').eq('id',id).is('deleted_at',null).single());
  const [crew,tasks,comments,photos,docs,employees]=await Promise.all([
    ...['job_assignments','job_checklists','job_comments','job_photos','job_documents'].map(t=>
      t==='job_assignments'?q(db.from(t).select('employee_id').eq('job_id',id)):
      reportRows(t,x=>x.select('*').eq('job_id',id))),
    reportRows('employees',x=>x.select('id,full_name'))
  ]);
  reportGuard(owner);
  const names=new Map(employees.map(e=>[e.id,e.full_name]));
  const name=uid=>names.get(uid)||'Name unavailable';
  tasks.sort((a,b)=>a.sort_order-b.sort_order);
  for(const set of [comments,photos,docs])set.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
  return {job,crew:crew.map(x=>name(x.employee_id)),tasks,comments,photos,docs,name,generated:new Date().toISOString()};
}
function reportLines(d,mode) {
  const {job:j,crew,tasks,comments,photos,docs,name}=d;
  const lines=[],title=t=>lines.push(['title',t]),line=t=>lines.push(['line',String(t)]);
  const done=tasks.filter(t=>t.completed).length;
  const approved=photos.filter(p=>p.review_status==='Approved').length;
  const rejected=photos.filter(p=>p.review_status==='Rejected').length;
  const full=mode==='completion'||mode==='archive';
  title(j.job_number+' - '+j.job_name);
  line([j.customer,j.address].filter(Boolean).join(' | ')||'Site details not recorded');
  line('Crew: '+(crew.join(', ')||'Unassigned'));
  line('Created: '+reportDate(j.created_at)+'   |   Due: '+(j.due_date||'Not set'));
  if(j.status==='Completed')line('Completed: '+reportDate(j.completed_at));
  title('Work summary');
  line(j.status+'   |   Reported progress: '+j.progress+'%   |   Checklist: '+done+' of '+tasks.length+' complete');
  line('Photos: '+approved+' approved, '+rejected+' rejected, '+(photos.length-approved-rejected)+' awaiting review');
  if(done<tasks.length||approved<photos.length)line('Follow-up: '+(tasks.length-done)+' open tasks and '+(photos.length-approved)+' photos without approval.');
  if(mode!=='qc'){title('Scope of work');line(j.scope_of_work||'No scope recorded.');}
  title(mode==='qc'?'Outstanding tasks':'Installation checklist');
  let phase=null;
  const shown=tasks.filter(t=>mode!=='qc'||!t.completed);
  if(!shown.length)line(tasks.length?'No outstanding tasks.':'No checklist recorded.');
  for(const t of shown){
    if(phase!==t.phase){phase=t.phase;lines.push(['label',phase||'General']);}
    line((t.completed?'[Done] ':'[Open] ')+t.task+(t.completed&&t.completed_by?' - '+name(t.completed_by):'')+(t.completed_at?' | '+reportDate(t.completed_at):''));
  }
  title('Job comments');
  if(!comments.length)line('No posted comments.');
  for(const c of comments){lines.push(['label',name(c.employee_id)+' | '+reportDate(c.created_at)]);line(c.comment);}
  if(full){title('Attached documents');if(!docs.length)line('No documents attached.');docs.forEach((f,i)=>line((i+1)+'. '+f.file_name));}
  if(mode!=='progress'){
    title('Photo review');
    if(!photos.length)line('No photos attached.');
    photos.forEach((ph,i)=>{
      lines.push(['label','Photo '+(i+1)+' | '+(ph.category||'General')+' | '+(ph.review_status||'Pending')]);
      line(name(ph.uploaded_by)+' | '+reportDate(ph.created_at));
      if(ph.notes)line(ph.notes);
      if(ph.review_notes)line('Reviewer: '+ph.review_notes);
      lines.push(['photo',i]);
    });
  }
  return lines;
}
function reportFile(d,row,photo,owner){
  reportGuard(owner);
  if(!row.file_path?.startsWith(d.job.id+'/')||row.file_path.split('/').includes('..'))throw Error('Attachment is outside the selected job.');
  return q(db.storage.from(photo?'job-photos':'job-documents').download(row.file_path));
}
function reportTitle(mode,j){
  if(mode==='archive')mode=j.status==='Completed'?'completion':'progress';
  return ({completion:'Job completion',progress:'Job progress',qc:'Quality control'})[mode]+' report';
}
function reportSafe(s){
  return String(s||'file').replace(/[^a-zA-Z0-9._-]+/g,'_').replace(/^\.+/,'').slice(-145)||'file';
}
function reportDownload(blob,file){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=file;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);
}
async function jobReport(id,mode){
  requireAdmin();
  const owner=user.id,d=await reportData(id,owner),j=d.job;
  if(mode==='completion'&&j.status!=='Completed')throw Error('Job is no longer completed.');
  const p=panel(),lines=reportLines(d,mode);
  button(p,'Reports',reports).className='secondary';
  button(p,'Open job',()=>detail(id)).className='secondary';
  el('h2',mode==='archive'?'Job archive':reportTitle(mode,j),p);
  el('small','C&E FieldOps  |  '+reportDate(d.generated)+'  |  Internal use',p);
  const info=el('p',d.docs.length+' attached documents and '+d.photos.length+' photos. Only files saved in FieldOps can be archived.',p);
  const actions=el('div',null,p);
  const pdf=button(actions,'Download PDF',()=>exportJob(false));
  const zip=button(actions,'Download ZIP',()=>exportJob(true));
  const status=el('p','',p);status.setAttribute('role','status');
  async function exportJob(archive){
    reportGuard(owner);pdf.disabled=zip.disabled=true;
    try{
      const fresh=await reportData(id,owner);
      const type=archive?'archive':mode;
      const title=reportTitle(type,fresh.job);
      const file='CE-'+reportSafe(fresh.job.job_number)+'-'+title.replaceAll(' ','-');
      const files=[],cache=new Map();
      let bytes=0;
      const load=async i=>{
        if(cache.has(i))return cache.get(i);
        const blob=await reportFile(fresh,fresh.photos[i],true,owner);
        if(archive)cache.set(i,blob);
        return blob;
      };
      if(archive){
        for(const [isPhoto,set] of [[false,fresh.docs],[true,fresh.photos]]){
          for(const [i,row] of set.entries()){
            status.textContent='Collecting attachment '+(files.length+1)+' of '+(fresh.docs.length+fresh.photos.length);
            const blob=isPhoto?await load(i):await reportFile(fresh,row,false,owner);
            bytes+=blob.size;
            if(bytes>300*1024*1024)throw Error('Archive exceeds the 300 MB browser limit. Download the PDF and original files separately.');
            const base=isPhoto?row.file_path.split('/').pop().replace(/^[a-f0-9-]{36}-/i,''):row.file_name;
            files.push([(isPhoto?'Photos/':'Documents/')+String(i+1).padStart(3,'0')+'-'+reportSafe(base),blob]);
          }
        }
        const {job,crew,tasks,comments,photos,docs,generated}=fresh;
        files.push(['Job-records.json',new Blob([JSON.stringify({generated,job,crew,tasks,comments,photos,docs},null,2)])]);
      }
      const output=await reportPDF(fresh,type,load,status);
      reportGuard(owner);
      if(!p.isConnected)return;
      files.push([file+'.pdf',output.blob]);
      const blob=archive?await reportZIP(files,status):output.blob;
      reportGuard(owner);
      if(!p.isConnected)return;
      reportDownload(blob,archive?'CE-'+reportSafe(fresh.job.job_number)+'-archive.zip':file+'.pdf');
      status.textContent='Download requested.'+(output.skipped?' '+output.skipped+' photo previews unavailable. '+(archive?'Originals included.':'Use the ZIP for originals.'):'');
    }catch(e){status.textContent='Export stopped. '+(e.message||String(e));}
    finally{pdf.disabled=zip.disabled=false;}
  }
  for(const [kind,text] of lines){
    if(kind==='photo'){
      const b=button(p,'View photo '+(text+1),async()=>{reportGuard(owner);await openFile('job-photos',d.photos[text].file_path)});
      b.className='secondary';continue;
    }
    const e=el(kind==='title'?'h3':kind==='label'?'strong':'p',text,p);
    e.style.overflowWrap='anywhere';
    if(kind==='title')e.style.cssText='background:#edf4ff;color:#174d91;padding:10px;border-radius:8px;margin:18px 0 10px;overflow-wrap:anywhere';
    if(kind==='label')e.style.display='block';
  }
}
async function reportZIP(files,status){
  // Uncompressed ZIP32, UTF-8 names. Attachments are already compressed.
  if(files.length>=65535)throw Error('Too many files for one archive.');
  const table=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
    return n>>>0;
  });
  const parts=[],central=[],now=new Date();
  const time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
  const date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  let offset=0,centralSize=0;
  for(const [index,[path,file]] of files.entries()){
    status.textContent='Packing file '+(index+1)+' of '+files.length;
    const name=new TextEncoder().encode(path);
    let crc=0xffffffff;
    for(let n=0;n<file.size;n+=1048576){
      const bytes=new Uint8Array(await file.slice(n,n+1048576).arrayBuffer());
      for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^table[(crc^bytes[i])&255];
    }
    crc=(crc^0xffffffff)>>>0;
    function header(dir){
      const b=new Uint8Array((dir?46:30)+name.length),v=new DataView(b.buffer);
      let pos=0;
      function w(n){v.setUint16(pos,n,true);pos+=2}
      function l(n){v.setUint32(pos,n,true);pos+=4}
      l(dir?0x02014b50:0x04034b50);
      if(dir)w(20);
      w(20);w(2048);w(0);w(time);w(date);l(crc);l(file.size);l(file.size);w(name.length);w(0);
      if(dir){w(0);w(0);w(0);l(0);l(offset)}
      b.set(name,pos);return b;
    }
    const local=header(false),entry=header(true);
    parts.push(local,file);central.push(entry);centralSize+=entry.length;offset+=local.length+file.size;
    if(offset+centralSize>=0xffffffff)throw Error('Archive too large.');
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);
  end.setUint32(12,centralSize,true);end.setUint32(16,offset,true);
  return new Blob([...parts,...central,end.buffer],{type:'application/zip'});
}
function reportPages(images){
  // Letter pages containing browser-rendered JPEGs, with byte-accurate PDF offsets.
  const parts=[],offsets=[0];let size=0;
  function add(x){const b=typeof x==='string'?new Blob([x]):x;parts.push(b);size+=b.size}
  function obj(id,body){offsets[id]=size;add(id+' 0 obj\n'+body+'\nendobj\n')}
  add('%PDF-1.4\n%CEFO\n');
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  images.forEach((img,i)=>{
    const id=3+i*3;
    obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Img '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>');
    const cmd='q 612 0 0 792 0 0 cm /Img Do Q\n';
    obj(id+1,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream');
    offsets[id+2]=size;
    add((id+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1224 /Height 1584 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.size+' >>\nstream\n');
    add(img);add('\nendstream\nendobj\n');
  });
  const xref=size;
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const n of offsets.slice(1))add(String(n).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Root 1 0 R /Size '+offsets.length+' >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
async function reportPDF(d,mode,load,status){
  const canvas=document.createElement('canvas');
  canvas.width=1224;canvas.height=1584;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('PDF rendering unavailable on this device.');
  ctx.scale(2,2);
  const pages=[],blue='#1459b6',ink='#173350';
  let y=0,skipped=0;
  function draw(str,x,top,font,color,max=528){
    ctx.fillStyle=color;ctx.font=font;ctx.fillText(str,x,top,max);
  }
  function startPage(){
    ctx.fillStyle='#fff';ctx.fillRect(0,0,612,792);
    ctx.fillStyle=ink;ctx.fillRect(0,0,612,73);
    draw('C&E   /   FIELDOPS',42,28,'bold 11px Arial','#99cdfc');
    draw(reportTitle(mode,d.job),42,55,'bold 20px Arial','#fff',360);
    draw('#'+d.job.job_number,427,51,'bold 13px Arial','#fff',142);
    ctx.fillStyle=blue;ctx.fillRect(42,750,528,1);
    draw('INTERNAL    /    '+reportDate(d.generated),42,768,'10px Arial',ink,440);
    draw('Page '+(pages.length+1),510,768,'bold 10px Arial',ink);
    y=92;
  }
  async function finish(){
    status.textContent='Rendering PDF page '+(pages.length+1);
    const jpg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.91));
    if(!jpg||jpg.type!=='image/jpeg')throw Error('Cannot generate PDF on this browser.');
    pages.push(jpg);
  }
  async function space(n){if(y+n>734){await finish();startPage()}}
  startPage();
  for(let [kind,value] of reportLines(d,mode)){
    if(kind==='photo'){
      const file=await load(value);
      const url=URL.createObjectURL(file),image=new Image();
      try{
        image.src=url;
        try{await image.decode()}catch{skipped++;await space(24);draw('Photo '+(value+1)+' - preview unavailable. Original included in ZIP.',42,y+12,'italic 10px Arial',ink);y+=24;continue}
        const scale=Math.min(528/image.naturalWidth,278/image.naturalHeight);
        const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
        await space(h+31);
        draw('PHOTO '+(value+1),42,y+10,'bold 9px Arial',blue);
        ctx.drawImage(image,42,y+17,w,h);y+=h+31;
      }finally{URL.revokeObjectURL(url);image.removeAttribute('src')}
      continue;
    }
    const title=kind==='title',bold=kind==='label';
    const font=title?'bold 14px Arial':bold?'bold 11px Arial':'11px Arial';
    await space(title?60:bold?39:17);
    if(title)y+=5;
    ctx.font=font;
    for(const para of String(value).split(/\r?\n/)){
      let buf='';
      const flush=async()=>{
        await space(title?28:16);
        if(title){ctx.fillStyle='#eaf2fd';ctx.fillRect(42,y,528,24)}
        draw(buf,title?50:42,y+(title?17:12),font,title||bold?blue:ink,title?510:528);
        y+=title?25:16;buf='';ctx.font=font;
      };
      for(const word of para.split(/\s+/)){
        if(buf&&ctx.measureText(buf+' '+word).width>507)await flush();
        if(buf)buf+=' ';
        for(const char of word){
          if(buf.length>60&&ctx.measureText(buf+char).width>507)await flush();
          buf+=char;
        }
      }
      await flush();
    }
    y+=title?6:4;
  }
  await finish();canvas.width=0;
  return {blob:reportPages(pages),skipped};
}
