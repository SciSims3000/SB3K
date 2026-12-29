/* Local student-facing resource cards and a fresh follow-up check. */
(function(root,factory){
    const model=factory(root);
    if(typeof module==='object'&&module.exports)module.exports=model;
    else root.SB3KResourcePreviewUI=model;
})(typeof globalThis!=='undefined'?globalThis:this,root=>{
    'use strict';
    function el(doc,tag,text,cls){
        const node=doc.createElement(tag);
        if(text!==undefined)node.textContent=text;
        if(cls)node.className=cls;
        return node;
    }
    function retryUI(container,questions,rng=Math.random,onComplete=null){
        const doc=container.ownerDocument;
        container.replaceChildren();
        let index=0,correct=0,finished=false;const answers=[];
        const draw=()=>{
            container.replaceChildren();
            if(index===questions.length){
                let saved=false;
                if(!finished){finished=true;try{saved=onComplete?.(answers)===true}catch{}}
                container.append(el(doc,'strong','Follow-up: '+correct+' / '+questions.length+' correct.'),
                    el(doc,'p',saved?'Immediate follow-up saved in this fictional tab history. It is not delayed retention and does not change your activity result.':'This short check is not saved or counted in your activity result. Revisit this concept in another mixed retrieval session later.'));
                return;
            }
            const q=questions[index];
            container.append(el(doc,'p','Fresh question '+(index+1)+' of '+questions.length),
                el(doc,'strong',q.question));
            const feedback=el(doc,'p','');feedback.setAttribute('role','status');
            const next=el(doc,'button','Next question');next.type='button';next.hidden=true;
            next.addEventListener('click',()=>{if(next.hidden||next.disabled)return;next.disabled=true;index++;draw()});
            const opts=[...q.options];
            for(let i=opts.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(rng()*(i+1))));[opts[i],opts[j]]=[opts[j],opts[i]]}
            const buttons=opts.map(option=>{
                const button=el(doc,'button',option);button.type='button';
                button.addEventListener('click',()=>{
                    if(button.disabled)return;
                    for(const b of buttons)b.disabled=true;
                    const right=option===q.answer;
                    if(right)correct++;
                    answers.push({id:q.id,selected:option});
                    feedback.textContent=(right?'Correct.':'Not quite. The correct answer is '+q.answer+'.')+(q.feedback?' '+String(q.feedback):'');
                    next.hidden=false;next.textContent=index===questions.length-1?'Finish follow-up':'Next question';
                    next.focus();
                });
                return button;
            });
            container.append(...buttons,feedback,next);
        };
        draw();
    }
    function render(cards,status,recs,onComplete=null){
        const doc=cards.ownerDocument;
        cards.replaceChildren();
        status.textContent=recs.length
            ? 'Suggestions are based on at least two different missed questions in a concept. This is a fictional preview, not a diagnosis. '+(onComplete?'A completed follow-up may be saved in your opted-in tab history; resource clicks are never recorded.':'No resource link or follow-up result is recorded.')
            : 'No targeted resource suggested yet. A single missed question, a timeout or no practice is not enough evidence.';
        for(const rec of recs){
            const card=el(doc,'article',undefined,'resource-rec');
            card.append(el(doc,'h4',rec.title),
                el(doc,'p',rec.correct+' / '+rec.attempted+' correct in this attempt; '+rec.misses+' missed.'),
                el(doc,'p','Module book: '+rec.unit+', pp. '+rec.pages+' — '+rec.section+'. Ask your teacher for the approved student copy.'));
            const a=el(doc,'a',rec.resource.title);
            a.href=rec.resource.url;a.target='_blank';a.rel='noopener noreferrer';
            card.append(a,el(doc,'p',rec.resource.task));
            if(rec.retry.length){
                const start=el(doc,'button','Try '+rec.retry.length+' fresh question'+(rec.retry.length===1?'':'s'));start.type='button';
                const retry=el(doc,'div',undefined,'resource-retry');retry.hidden=true;
                start.addEventListener('click',()=>{start.disabled=true;retry.hidden=false;retryUI(retry,rec.retry,Math.random,onComplete?answers=>onComplete(rec,answers):null)});
                card.append(start,retry);
            }else card.append(el(doc,'p','No unseen questions are available for this concept in the pilot bank. Revisit later rather than repeating the same question immediately.'));
            cards.append(card);
        }
    }
    return Object.freeze({render,retryUI});
});
