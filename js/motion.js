/* Motion grammar measured from the reference: GSAP text + Elementor viewport math. */
(() => {
  'use strict';
  const root=document.documentElement;
  const $=s=>document.querySelector(s);
  const $$=s=>[...document.querySelectorAll(s)];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const desktop=matchMedia('(min-width:801px) and (hover:hover) and (pointer:fine)');
  const wide=matchMedia('(min-width:1025px)');
  const played=new WeakSet();
  let context,splitInstances=[],styleSnapshots=new Map(),effects=[],resizeTimer,heroPlayed=false,booted=false;
  const clamp=(v,a=0,b=100)=>Math.max(a,Math.min(b,v));
  const enabled=()=>!reduced.matches&&!root.classList.contains('motion-paused');
  const remember=el=>{if(el&&!styleSnapshots.has(el))styleSnapshots.set(el,el.getAttribute('style'));};
  const visible=el=>el&&el.getClientRects().length&&getComputedStyle(el).display!=='none';

  function prepareLayers(){
    $$('.hero-decor').forEach(img=>{
      if(img.tagName!=='IMG')return;
      const shell=document.createElement('div');shell.className=img.className;shell.dataset.motionShell='hero';
      const layer=document.createElement('div');layer.className='hero-layer-scroll';
      img.before(shell);shell.append(layer);layer.append(img);img.className='hero-layer-image';img.removeAttribute('data-parallax');
    });
    $$('.collage-piece').forEach(card=>{if(card.parentElement.classList.contains('collage-item-shell'))return;const shell=document.createElement('div');shell.className='collage-item-shell';card.before(shell);shell.append(card);});
    const work=$('.work-display');if(work&&!work.parentElement.classList.contains('motion-slide-mask')){const shell=document.createElement('div');shell.className='motion-slide-mask';work.before(shell);shell.append(work);}
    const intro=$('.intro-copy');if(intro&&!intro.parentElement.classList.contains('intro-copy-flight')){const shell=document.createElement('div');shell.className='intro-copy-flight';intro.before(shell);shell.append(intro);}
    const introCTA=$('.intro>.button');if(introCTA){const shell=document.createElement('div');shell.className='intro-cta-flight';introCTA.before(shell);shell.append(introCTA);}
    if (!$('.archive-ornament')) {
      const folder = 'assets/decor/archive-folder.webp';
      let ornamentIndex = 0;
      $$('.collage-column').forEach((column, index) => {
        const cards = [...column.querySelectorAll('.collage-item-shell')]
          .filter(shell => !shell.firstElementChild.hasAttribute('data-collage-insert'));
        const anchors = index === 0 ? [cards[0], cards[2]] : [cards[1]];
        anchors.filter(Boolean).forEach(card => {
          const shell = document.createElement('div');
          shell.className = `archive-ornament archive-ornament-${ornamentIndex++}`;
          shell.setAttribute('aria-hidden', 'true');
          const motion = document.createElement('div');
          motion.className = 'archive-ornament-motion';
          const img = document.createElement('img');
          img.src = folder;
          img.alt = '';
          img.width = 600;
          img.height = 600;
          img.loading = 'lazy';
          motion.append(img);
          shell.append(motion);
          card.after(shell);
        });
      });
    }
  }

  // Exact directionMovePoint implementation, including the reference's range holds.
  function movePoint(p,direction='out-in',range=[20,80]){
    const [start,end]=range;
    if(p<start){if(direction==='out-in')return 0;if(direction==='in-out')return 100;const v=start?p/start*100:0;return direction==='in-out-in'?100-v:v;}
    if(p<end){if(direction==='in-out-in')return 0;if(direction==='out-in-out')return 100;const v=(p-start)/(end-start)*100;return direction==='in-out'?100-v:v;}
    if(direction==='in-out')return 0;if(direction==='out-in')return 100;const v=end===100?0:(100-p)/(100-end)*100;return direction==='in-out-in'?100-v:v;
  }
  function transformValue(p,setting){let value=clamp(p,...(setting.range||[0,100]));if(setting.negative)value=100-value;return -(value-50)*setting.speed;}

  function viewportEffect(target,settings,{anchor=target,factor=1,blurTarget=target,name='viewport'}={}){
    if(!visible(target))return;
    const record={name,target,settings,progress:0};effects.push(record);
    // Keep one context-owned snapshot for teardown, then update without allocating
    // a retained gsap.set tween for every ScrollTrigger callback.
    const initial={};
    for(const property of ['x','y','rotation','scale'])if(settings[property])initial[property]=gsap.getProperty(target,property);
    const hasTransform=Object.keys(initial).length>0;
    if(hasTransform)gsap.set(target,initial);
    if(settings.blur)gsap.set(blurTarget,{filter:gsap.getProperty(blurTarget,'filter')||'none'});
    const setTransform=hasTransform?gsap.quickSetter(target,'css'):null;
    const setBlur=settings.blur?gsap.quickSetter(blurTarget,'filter'):null;
    const apply=self=>{
      const p=Math.round(self.progress*10000)/100;record.progress=p;
      const vars={};
      if(settings.x)vars.x=transformValue(p,settings.x)*factor;
      if(settings.y)vars.y=transformValue(p,settings.y)*factor;
      if(settings.rotation)vars.rotation=transformValue(p,settings.rotation)*factor;
      if(settings.scale)vars.scale=1+settings.scale.speed*movePoint(p,settings.scale.direction,settings.scale.range)/1000*factor;
      setTransform?.(vars);
      if(settings.blur){const v=settings.blur.level*(1-movePoint(p,settings.blur.direction,settings.blur.range)/100);setBlur(`blur(${Math.max(0,v).toFixed(3)}px)`);}
    };
    const trigger=ScrollTrigger.create({id:`ng-${name}`,trigger:anchor,start:'top bottom',end:'bottom top',onUpdate:apply,onRefresh:apply});
    apply(trigger);
  }

  function characterReveal(el,kind='charsUp'){
    if(!visible(el)||played.has(el))return;
    const byChars=kind==='charsUp';
    const split=SplitText.create(el,{type:byChars?'words,chars':'words',mask:'words',wordsClass:'motion-word',charsClass:'motion-char',aria:'auto'});
    splitInstances.push(split);
    gsap.fromTo(byChars?split.chars:split.words,{yPercent:byChars?100:-100},{yPercent:0,duration:1.5,stagger:.1,ease:'expo.out',scrollTrigger:{id:`ng-text-${el.id||kind}`,trigger:el,start:'top bottom',once:true},onComplete:()=>{played.add(el);split.revert();}});
  }

  function introWords(){
    const el=$('.intro-copy');if(!visible(el))return;
    remember(el);
    const split=SplitText.create(el,{type:'words',wordsClass:'motion-word',aria:'auto'});splitInstances.push(split);
    const words=split.words;
    const inner=words.map(word=>{const span=document.createElement('span');span.className='motion-word-inner';while(word.firstChild)span.append(word.firstChild);word.append(span);return span;});
    gsap.fromTo(inner,{opacity:0},{opacity:1,duration:2.1,stagger:.01,ease:'expo.out',scrollTrigger:{id:'ng-intro-word-fade',trigger:el,start:'top+=100 bottom',end:'bottom center',scrub:1}});
    if(window.Flip&&desktop.matches){
      el.style.textAlignLast='auto';
      const height=el.getBoundingClientRect().height,state=Flip.getState(words);
      el.style.textAlign='justify';el.style.textAlignLast='justify';el.style.minHeight=`${height}px`;
      Flip.to(state,{duration:1,ease:'none',absolute:true,absoluteOnLeave:true,scrollTrigger:{id:'ng-intro-layout',trigger:el,start:el.getBoundingClientRect().top+scrollY<innerHeight?0:'top bottom+=200',end:'top center',scrub:1.2}});
    }
  }

  function serviceReveal(){
    const header=$('.services-header');
    const grid=$('#services-grid');
    if(!visible(header)||!visible(grid))return;
    const stacked=matchMedia('(max-width:800px)').matches;
    const cards=grid.querySelectorAll('.service-card');

    // Draw the loop first, then its tip as the cards come into view.
    const heading=gsap.timeline({scrollTrigger:{
      id:'ng-services-heading',trigger:header,start:'top 96%',
      endTrigger:grid,end:'top 68%',scrub:.35
    }});
    heading.from('.services-kicker, #services-title',{
      y:28,opacity:.25,duration:.65,stagger:.1,ease:'power2.out'
    }).from('.services-arrow path:first-child',{
      strokeDashoffset:1000,duration:.75,ease:'none'
    },.25).from('.services-arrow path:last-child',{
      strokeDashoffset:1000,duration:.15,ease:'none'
    });

    // Anchor to the grid so opening a service never moves the scroll trigger.
    gsap.from(cards,{
      x:i=>stacked?(i%2?36:-36):(1.5-i)*68,
      y:i=>stacked?28:76+Math.abs(1.5-i)*32,
      rotation:i=>stacked?(i%2?3:-3):(i-1.5)*7,
      scale:stacked ? .96 : .9,
      opacity:.35,
      stagger:.12,
      ease:'back.out(1.2)',
      scrollTrigger:{
        id:'ng-services-cards',trigger:grid,start:'top 98%',
        end:stacked?'top 38%':'top 54%',scrub:.4
      }
    });
  }

  function aboutReveal(){
    const portrait=$('.about-portrait');
    if(!visible(portrait))return;
    const columns=matchMedia('(min-width:1101px)').matches;
    // Reset only below the viewport, so scrolling back up never hides a visible card.
    const entrance=(trigger,id)=>gsap.timeline({scrollTrigger:{
      id:`ng-about-${id}`,trigger,start:'top 96%',toggleActions:'play none none reset'
    }});

    entrance($('.about-intro'),'intro')
      .from('#about-title, .about-intro p',{y:24,opacity:0,duration:.65,stagger:.1,ease:'power3.out'});
    entrance($('.about-milestones'),'heading')
      .from('.about-milestones > *',{y:14,opacity:0,duration:.45,stagger:.08,ease:'power2.out'});

    // The portrait stays in its grid cell while the image settles inside the frame.
    gsap.from('#about-image',{
      scale:1.1,yPercent:3,ease:'power2.out',
      scrollTrigger:{id:'ng-about-portrait',trigger:portrait,start:'top bottom',end:'top 36%',scrub:.45}
    });
    const caption=portrait.querySelector('figcaption');
    entrance(caption,'caption')
      .from(caption,{y:30,opacity:0,duration:.55,ease:'power3.out'})
      .from(caption.querySelector('svg'),{rotation:-90,scale:.45,duration:.65,ease:'back.out(1.6)'},.12)
      .fromTo(caption,{'--glint':'-100%'},{'--glint':'100%',duration:.95,ease:'power1.inOut'},.24);

    // Trigger by card rather than column so stacked cards wait for their turn on phones.
    $$('#about-numbers > div, .about-chapter').forEach((card,i)=>{
      const number=card.querySelector('strong');
      const side=number?-1:1;
      const delay=columns?(i%3)*.075+(number?0:.08):0;
      const timeline=entrance(card,`card-${i}`);
      timeline.from(card,{
        x:columns?side*48:0,y:columns?24:32,rotation:columns?side*3:0,
        scale:.96,opacity:0,duration:.65,ease:'back.out(1.25)'
      },delay);
      if(!number){
        timeline.from(card.querySelector('svg'),{
          scale:.4,rotation:-22,duration:.55,ease:'back.out(2)'
        },delay+.16);
        return;
      }

      const label=number.textContent;
      const total=parseInt(label,10);
      const meter=card.querySelector('.about-meter');
      const counter={progress:0};
      // Keep the accessible label and the bar's actual fill intact across replays.
      remember(meter);
      gsap.core.context().add(()=>()=>{number.textContent=label;});
      timeline.to(counter,{
        progress:1,duration:1.15,ease:'power2.out',
        onUpdate:()=>{
          number.textContent=label.replace(/^\d+/,Math.round(total*counter.progress));
          meter.style.setProperty('--progress',counter.progress);
        }
      },delay);
    });
  }

  function processReveal(){
    const section=$('#process');
    if(!section)return;
    const intro=gsap.timeline({scrollTrigger:{
      id:'ng-process-intro',trigger:section,start:'top 87%',end:'top 12%',scrub:.28
    }});
    intro.from('#process-title',{y:18,opacity:0,duration:.45,ease:'power2.out'})
      .from('.process-wheel',{yPercent:8,rotationX:-14,opacity:.25,duration:1,ease:'power3.out'},0)
      .from('.process-dial',{scaleY:0,duration:.65,ease:'power2.out'},.12)
      .from('.process-details',{y:24,opacity:0,duration:.65,ease:'power2.out'},.22);
  }

  function ridgeReveal(){
    const journey=$('.ridge-journey');
    if(!journey)return;
    gsap.fromTo('.ridge-landscape',{'--ridge-in':1},{'--ridge-in':0,ease:'none',
      scrollTrigger:{id:'ng-ridge-in',trigger:journey,start:'top bottom',end:'top top',scrub:.2}
    });
    // Release the pinned journey before fading the final job into Education.
    gsap.timeline({scrollTrigger:{
      id:'ng-ridge-out',trigger:journey,start:'bottom bottom',end:'bottom 12%',scrub:.2
    }})
      .fromTo('.ridge-stage',{'--ridge-out':0},{'--ridge-out':1,duration:.45,ease:'power1.out'},0)
      .to('.ridge-stage',{opacity:0,duration:1,ease:'sine.inOut'},0);
  }

  function testimonialReveal(){
    const grid=$('#testimonials-grid');
    if(!visible(grid))return;
    const stacked=matchMedia('(max-width:800px)').matches;
    characterReveal($('#testimonials-title'),'wordsDown');
    gsap.from('#testimonials .eyebrow',{
      y:12,opacity:0,duration:.5,ease:'power2.out',
      scrollTrigger:{trigger:'#testimonials .section-heading',start:'top 96%',once:true}
    });

    // Stagger the row, but let each stacked card enter on its own scroll cue.
    grid.querySelectorAll('.quote-card').forEach((card,i)=>{
      const delay=stacked?0:i*.11;
      const tilt=stacked?(i%2?1.5:-1.5):(i-1)*2.5;
      gsap.timeline({scrollTrigger:{
        id:`ng-testimonial-${i}`,trigger:stacked?card:grid,
        start:'top 97%',toggleActions:'play none none reset'
      }})
        .from(card,{
          y:stacked?30:48,rotation:tilt,scale:.965,opacity:0,
          duration:.72,ease:'power3.out'
        },delay)
        .from(card.querySelector('.quote-mark'),{
          scale:.45,rotation:-22,opacity:0,duration:.58,ease:'back.out(2)'
        },delay+.09)
        .from(card.querySelector('blockquote'),{
          y:12,opacity:0,duration:.5,ease:'power2.out'
        },delay+.16)
        .from(card.querySelectorAll('cite, p'),{
          y:8,opacity:0,duration:.4,stagger:.06,ease:'power2.out'
        },delay+.31);
    });
  }

  function colorFlow(){
    // The Type Wheel has its own fixed white surface.
    const sections=[['.hero','#F1F6FF'],['.intro','#FFFFFF'],['.services','#F1F6FF'],['.visual-archive','#FFFFFF'],['.toolkit','#2457EB'],['.work','#FFFFFF'],['.deck-spotlight','#F1F6FF'],['.about','#F7FAFF'],['.ridge-journey','#FFFFFF'],['.education-row','#FFFFFF'],['.testimonials','#EDF3FF'],['.clients','#FFFFFF'],['.contact','#2457EB'],['.footer','#F1F6FF']];
    root.classList.add('motion-color-flow');remember(document.body);
    const luminance=rgb=>rgb.map(value=>{const v=value/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((total,value,i)=>total+value*[.2126,.7152,.0722][i],0);
    const palette=[['#11254B',[17,37,75]],['#61708D',[97,112,141]],['#2457EB',[36,87,235]],['#FFFFFF',[255,255,255]],['#000000',[0,0,0]]].map(([hex,rgb])=>({hex,lum:luminance(rgb)}));
    let lastContrast='';
    const contrast=()=>{
      const values=String(gsap.getProperty(document.body,'backgroundColor')).match(/[\d.]+/g);if(!values)return;
      const background=luminance(values.slice(0,3).map(Number));
      const passes=color=>(Math.max(background,color.lum)+.05)/(Math.min(background,color.lum)+.05)>=4.5;
      const ink=[palette[0],palette[3],palette[4]].find(passes);
      const muted=passes(palette[1])?palette[1]:ink;
      const accent=passes(palette[2])?palette[2]:ink;
      const key=[ink.hex,muted.hex,accent.hex].join('|');if(key===lastContrast)return;lastContrast=key;
      document.body.style.setProperty('--flow-ink',ink.hex);
      document.body.style.setProperty('--flow-muted',muted.hex);
      document.body.style.setProperty('--flow-accent',accent.hex);
    };
    const atCenter=sections.filter(([sel])=>{const r=$(sel)?.getBoundingClientRect();return r&&r.top<=innerHeight/2;}).at(-1);
    gsap.set(document.body,{backgroundColor:atCenter?.[1]||sections[0][1]});contrast();
    const flowContext=gsap.core.context();
    let backgroundTween;
    flowContext?.add(()=>()=>backgroundTween?.kill());
    sections.forEach(([sel,color])=>{
      const el=$(sel);if(!el)return;
      const paint=()=>{
        const animate=()=>{
          backgroundTween?.kill();
          backgroundTween=gsap.to(document.body,{backgroundColor:color,duration:.6,overwrite:true,onUpdate:contrast,onComplete:contrast});
        };
        // ScrollTrigger context-wraps callbacks. Keep only the active color tween,
        // rather than retaining every completed transition until the next rebuild.
        if(flowContext)flowContext.ignore(animate);else animate();
      };
      ScrollTrigger.create({id:`ng-bg-${el.id||sel}`,trigger:el,start:'top center',end:'bottom center',onEnter:paint,onEnterBack:paint});
    });
  }

  function build(){
    if(!enabled()||!window.gsap||!window.ScrollTrigger||!window.SplitText)return;
    gsap.registerPlugin(ScrollTrigger,SplitText,...(window.Flip?[Flip]:[]));
    root.classList.add('reference-motion');
    context=gsap.context(()=>{
      const strength=desktop.matches?1:.55;
      colorFlow();
      // The shutter already introduces the hero when the camera sequence runs.
      if(root.hasAttribute('data-camera-preload')||root.hasAttribute('data-camera-intro-played'))heroPlayed=true;
      if(!heroPlayed&&scrollY<300){
        heroPlayed=true;
        gsap.from('.hero-name',{opacity:0,duration:1.15,ease:'expo.out'});
        gsap.from('.hero-portrait-wrap',{y:35,opacity:0,duration:1.1,delay:.16,ease:'expo.out'});
        gsap.from('.hero-intro,.hero-aside',{y:20,opacity:0,duration:.8,delay:.3,stagger:.1,ease:'expo.out'});
        gsap.from('.hero-layer-image',{scale:.7,opacity:0,duration:1.05,stagger:.09,delay:.15,ease:'expo.out'});
      }
      const heroEffects=[
        {x:{speed:1},y:{speed:1},scale:{speed:2,direction:'out-in',range:[20,80]}},
        {x:{speed:1,negative:true},rotation:{speed:1},scale:{speed:2,direction:'out-in',range:[20,80]}},
        {x:{speed:1},y:{speed:1},rotation:{speed:1.1,negative:true},scale:{speed:3,direction:'in-out',range:[20,80]}},
        {x:{speed:1},rotation:{speed:1},scale:{speed:2,direction:'out-in',range:[20,80]}}
      ];
      $$('.hero-decor').forEach((shell,i)=>viewportEffect(shell.querySelector('.hero-layer-scroll'),heroEffects[i%4],{anchor:shell,factor:strength,name:`hero-decoration-${i}`}));
      // The name drifts more slowly than the page, as in the original hero.
      viewportEffect($('.hero-name'),{y:{speed:1.5,negative:true}},{anchor:$('.hero'),factor:strength,name:'hero-name'});
      introWords();
      viewportEffect($('.intro-copy'),{scale:{speed:1,direction:'in-out',range:[20,80]}},{anchor:$('.intro-copy-flight'),factor:strength,name:'intro-scale'});
      viewportEffect($('.intro-cta-flight'),{scale:{speed:1,direction:'out-in-out',range:[20,80]}},{anchor:$('#intro'),factor:strength,name:'intro-cta-scale'});
      characterReveal($('.intro-statement'));
      serviceReveal();
      characterReveal($('#archive-title'));
      if(desktop.matches){
        const toolkitTitle=$('#toolkit-title');
        if(toolkitTitle)viewportEffect(toolkitTitle,{y:{speed:2,range:[0,73]},scale:{speed:1,direction:'out-in',range:[20,80]}},{anchor:toolkitTitle.closest('.section-heading'),name:'stage-title-1'});
      }
      const collageShells = $$('.collage-item-shell');
      const originalShells = collageShells.filter(shell => !shell.firstElementChild.hasAttribute('data-collage-insert'));
      const addedShells = collageShells.filter(shell => shell.firstElementChild.hasAttribute('data-collage-insert'));
      [...originalShells, ...addedShells].forEach((shell,i)=>{
        if(!visible(shell))return;
        const card=shell.querySelector('.collage-piece');
        viewportEffect(card,{...(i%3!==1?{y:{speed:i===3?4:2}}:{}),blur:{level:5,direction:'out-in-out',range:[30,70]}},{anchor:shell,factor:strength,blurTarget:card.querySelector('img'),name:`artwork-${i}`});
      });
      $$('.archive-ornament').forEach((shell,i)=>viewportEffect(shell.firstElementChild,{y:{speed:2},rotation:{speed:1,negative:i%2===1},scale:{speed:i%2?4:2,direction:i%2?'out-in-out':'out-in',range:[20,80]}},{anchor:shell,factor:strength,name:`archive-decoration-${i}`}));
      const work=$('.work-display');
      if(desktop.matches){
        gsap.fromTo(work,{x:()=>innerWidth},{x:()=>{const w=work.scrollWidth;return w>innerWidth?-(w-innerWidth+300):0;},ease:'none',duration:1.5,scrollTrigger:{id:'ng-work-slide',trigger:work.parentElement,start:'top+=100 bottom',end:'bottom center',scrub:1,invalidateOnRefresh:true}});
        const toolAngles=[-18,28,-12,16,-23,34,-9,15,-14,10];
        $$('.tool-flight').forEach((card,i)=>{remember(card);card.style.setProperty('--r',`${toolAngles[i%toolAngles.length]}deg`);const stage=$('#tool-stage'),baseX=card.offsetLeft,baseY=card.offsetTop;gsap.from(card,{x:stage.clientWidth/2-baseX-card.offsetWidth/2,y:stage.clientHeight/2-baseY-card.offsetHeight/2,rotation:-parseFloat(getComputedStyle(card).rotate||'0'),opacity:0,duration:2,delay:.1+(i*.137% .4),ease:'expo.out',scrollTrigger:{id:`ng-tool-entrance-${i}`,trigger:stage,start:'top bottom',once:true}});});
        const deckTitle=$('#decks-title');
        gsap.fromTo(deckTitle,{scale:2,opacity:0,color:'#6B7FA3'},{scale:1,opacity:1,color:'#2457EB',duration:1.5,stagger:.1,ease:'none',scrollTrigger:{id:'ng-deck-scale',trigger:deckTitle.closest('.section-heading'),start:'top 80%',end:'top 30%',scrub:1,invalidateOnRefresh:true}});
        viewportEffect($('.contact h2'),{y:{speed:1.5,range:[0,73]},scale:{speed:1,direction:'out-in',range:[20,80]}},{anchor:$('.contact'),name:'contact-title'});
      }else{
        characterReveal(work,'wordsDown');characterReveal($('#decks-title'),'wordsDown');characterReveal($('.contact h2'),'wordsDown');
      }
      aboutReveal();
      processReveal();
      ridgeReveal();
      testimonialReveal();
      const skip=new Set([$('.intro-statement'),$('.intro-copy'),work,$('.contact h2'),...$$('.section-heading, #testimonials-grid .quote-card'),$('#testimonials-title')]);
      $$('[data-reveal]').filter(el=>!skip.has(el)&&!played.has(el)).forEach(el=>gsap.from(el,{y:20,opacity:0,duration:1.5,ease:'expo.out',scrollTrigger:{trigger:el,start:'top bottom',once:true},onComplete:()=>played.add(el)}));
    });
    ScrollTrigger.refresh();
  }

  function teardown(){
    context?.revert();context=null;
    splitInstances.forEach(s=>s.revert());splitInstances=[];
    styleSnapshots.forEach((style,el)=>{if(style===null)el.removeAttribute('style');else el.setAttribute('style',style);});styleSnapshots.clear();effects=[];
    root.classList.remove('reference-motion','motion-color-flow');
  }
  function rebuild(){if(!booted)return;teardown();try{build();}catch(error){teardown();console.error('Portfolio motion could not initialize:',error);}}
  function scheduleRebuild(){clearTimeout(resizeTimer);resizeTimer=setTimeout(rebuild,220);}
  prepareLayers();
  window.NGMotion={refresh:()=>window.ScrollTrigger?.refresh(),rebuild,inspect:()=>effects.map(e=>({name:e.name,progress:e.progress,settings:e.settings,transform:getComputedStyle(e.target).transform})),movePoint};
  window.addEventListener('ng:motion-preference',rebuild);
  let width=innerWidth;
  window.addEventListener('resize',()=>{if(innerWidth!==width){width=innerWidth;scheduleRebuild();}});
  desktop.addEventListener('change',scheduleRebuild);wide.addEventListener('change',scheduleRebuild);
  Promise.resolve(document.fonts?.ready).then(()=>{booted=true;rebuild();});
})();
