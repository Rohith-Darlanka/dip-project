// ═══════════════════════════════════════════════════════
//  PIXELLAB — Digital Image Processing Core Algorithms
//  Fast FFT: Cooley-Tukey  |  AI Studio: Pure DIP/JS
// ═══════════════════════════════════════════════════════
const DIP = (() => {

  function clamp(v,lo=0,hi=255){ return Math.max(lo,Math.min(hi,v)); }
  function clampByte(v){ return clamp(Math.round(v)); }
  function copyImageData(src){ return new ImageData(new Uint8ClampedArray(src.data),src.width,src.height); }
  function emptyImageData(w,h){ return new ImageData(new Uint8ClampedArray(w*h*4),w,h); }
  function idx(x,y,w){ return (y*w+x)*4; }
  function toGray(r,g,b){ return 0.299*r+0.587*g+0.114*b; }
  function putImageData(canvas,imgData){ canvas.width=imgData.width; canvas.height=imgData.height; canvas.getContext('2d').putImageData(imgData,0,0); }
  function getImageData(canvas){ return canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height); }

  // ─── ARITHMETIC ──────────────────────────────────────
  const arithmetic = {
    add(a,b,alpha=1){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(a.data[i]+alpha*b.data[i]);o.data[i+1]=clampByte(a.data[i+1]+alpha*b.data[i+1]);o.data[i+2]=clampByte(a.data[i+2]+alpha*b.data[i+2]);o.data[i+3]=255;} return o; },
    subtract(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(a.data[i]-b.data[i]);o.data[i+1]=clampByte(a.data[i+1]-b.data[i+1]);o.data[i+2]=clampByte(a.data[i+2]-b.data[i+2]);o.data[i+3]=255;} return o; },
    multiply(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(a.data[i]*b.data[i]/255);o.data[i+1]=clampByte(a.data[i+1]*b.data[i+1]/255);o.data[i+2]=clampByte(a.data[i+2]*b.data[i+2]/255);o.data[i+3]=255;} return o; },
    divide(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(b.data[i]>0?(a.data[i]/b.data[i])*255:255);o.data[i+1]=clampByte(b.data[i+1]>0?(a.data[i+1]/b.data[i+1])*255:255);o.data[i+2]=clampByte(b.data[i+2]>0?(a.data[i+2]/b.data[i+2])*255:255);o.data[i+3]=255;} return o; },
    blend(a,b,alpha=0.5){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(alpha*a.data[i]+(1-alpha)*b.data[i]);o.data[i+1]=clampByte(alpha*a.data[i+1]+(1-alpha)*b.data[i+1]);o.data[i+2]=clampByte(alpha*a.data[i+2]+(1-alpha)*b.data[i+2]);o.data[i+3]=255;} return o; },
    difference(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=Math.abs(a.data[i]-b.data[i]);o.data[i+1]=Math.abs(a.data[i+1]-b.data[i+1]);o.data[i+2]=Math.abs(a.data[i+2]-b.data[i+2]);o.data[i+3]=255;} return o; },
    and(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=a.data[i]&b.data[i];o.data[i+1]=a.data[i+1]&b.data[i+1];o.data[i+2]=a.data[i+2]&b.data[i+2];o.data[i+3]=255;} return o; },
    or(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=a.data[i]|b.data[i];o.data[i+1]=a.data[i+1]|b.data[i+1];o.data[i+2]=a.data[i+2]|b.data[i+2];o.data[i+3]=255;} return o; },
    xor(a,b){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=a.data[i]^b.data[i];o.data[i+1]=a.data[i+1]^b.data[i+1];o.data[i+2]=a.data[i+2]^b.data[i+2];o.data[i+3]=255;} return o; },
    not(a){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=255-a.data[i];o.data[i+1]=255-a.data[i+1];o.data[i+2]=255-a.data[i+2];o.data[i+3]=255;} return o; },
    scalarAdd(a,k){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(a.data[i]+k);o.data[i+1]=clampByte(a.data[i+1]+k);o.data[i+2]=clampByte(a.data[i+2]+k);o.data[i+3]=255;} return o; },
    scalarMultiply(a,k){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(a.data[i]*k);o.data[i+1]=clampByte(a.data[i+1]*k);o.data[i+2]=clampByte(a.data[i+2]*k);o.data[i+3]=255;} return o; }
  };

  // ─── INTENSITY TRANSFORMS ─────────────────────────────
  const intensity = {
    complement(a){ return arithmetic.not(a); },
    toGrayscale(a){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){const g=clampByte(toGray(a.data[i],a.data[i+1],a.data[i+2]));o.data[i]=o.data[i+1]=o.data[i+2]=g;o.data[i+3]=255;} return o; },
    logTransform(a,c=1){ const o=copyImageData(a),sc=255/Math.log1p(255); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(c*Math.log1p(a.data[i])*sc);o.data[i+1]=clampByte(c*Math.log1p(a.data[i+1])*sc);o.data[i+2]=clampByte(c*Math.log1p(a.data[i+2])*sc);o.data[i+3]=255;} return o; },
    gammaTransform(a,gamma=1,c=1){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(c*Math.pow(a.data[i]/255,gamma)*255);o.data[i+1]=clampByte(c*Math.pow(a.data[i+1]/255,gamma)*255);o.data[i+2]=clampByte(c*Math.pow(a.data[i+2]/255,gamma)*255);o.data[i+3]=255;} return o; },
    contrastStretch(a,rMin=50,rMax=200){ const o=copyImageData(a),sc=255/(rMax-rMin||1); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte((a.data[i]-rMin)*sc);o.data[i+1]=clampByte((a.data[i+1]-rMin)*sc);o.data[i+2]=clampByte((a.data[i+2]-rMin)*sc);o.data[i+3]=255;} return o; },
    histogramEqualize(a){ const gray=new Uint8Array(a.width*a.height),hist=new Array(256).fill(0); for(let i=0,j=0;i<a.data.length;i+=4,j++){gray[j]=clampByte(toGray(a.data[i],a.data[i+1],a.data[i+2]));hist[gray[j]]++;} const cdf=new Array(256);cdf[0]=hist[0]; for(let i=1;i<256;i++)cdf[i]=cdf[i-1]+hist[i]; const cdfMin=cdf.find(v=>v>0),N=a.width*a.height,lut=cdf.map(v=>clampByte((v-cdfMin)/(N-cdfMin)*255)); const o=copyImageData(a); for(let i=0,j=0;i<a.data.length;i+=4,j++){const v=lut[gray[j]];o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;} return o; },
    threshold(a,t=128){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){const g=toGray(a.data[i],a.data[i+1],a.data[i+2]),v=g>=t?255:0;o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;} return o; },
    intensitySlicing(a,lo=100,hi=180){ const o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){const g=toGray(a.data[i],a.data[i+1],a.data[i+2]),v=(g>=lo&&g<=hi)?255:0;o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;} return o; },
    bitPlaneSlice(a,plane=7){ const o=copyImageData(a),mask=1<<plane; for(let i=0;i<a.data.length;i+=4){const g=clampByte(toGray(a.data[i],a.data[i+1],a.data[i+2])),v=(g&mask)?255:0;o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;} return o; }
  };

  const binary = {
    toBinary(a,t=128){ return intensity.threshold(a,t); },
    complement(a){ return arithmetic.not(a); },
    intersection(a,b){ return arithmetic.and(binary.toBinary(a),binary.toBinary(b)); },
    union(a,b){ return arithmetic.or(binary.toBinary(a),binary.toBinary(b)); },
    difference(a,b){ return arithmetic.and(binary.toBinary(a),binary.complement(binary.toBinary(b))); }
  };

  const geometric = {
    translate(a,tx,ty){ const o=emptyImageData(a.width,a.height); for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const sx=x-tx,sy=y-ty;if(sx>=0&&sx<a.width&&sy>=0&&sy<a.height){const si=idx(sx,sy,a.width),di=idx(x,y,a.width);o.data[di]=a.data[si];o.data[di+1]=a.data[si+1];o.data[di+2]=a.data[si+2];o.data[di+3]=255;}} return o; },
    rotate(a,angleDeg){ const rad=angleDeg*Math.PI/180,cos=Math.cos(-rad),sin=Math.sin(-rad),cx=a.width/2,cy=a.height/2; const o=emptyImageData(a.width,a.height); for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const dx=x-cx,dy=y-cy,sx=Math.round(cos*dx-sin*dy+cx),sy2=Math.round(sin*dx+cos*dy+cy);if(sx>=0&&sx<a.width&&sy2>=0&&sy2<a.height){const si=idx(sx,sy2,a.width),di=idx(x,y,a.width);o.data[di]=a.data[si];o.data[di+1]=a.data[si+1];o.data[di+2]=a.data[si+2];o.data[di+3]=255;}} return o; },
    scale(a,sx,sy,method='bilinear'){ const nw=Math.round(a.width*sx),nh=Math.round(a.height*sy),o=emptyImageData(nw,nh); for(let y=0;y<nh;y++) for(let x=0;x<nw;x++){const srcX=x/sx,srcY=y/sy;let r=0,g=0,b=0;if(method==='nearest'){const ix=clamp(Math.round(srcX),0,a.width-1),iy=clamp(Math.round(srcY),0,a.height-1),si=idx(ix,iy,a.width);r=a.data[si];g=a.data[si+1];b=a.data[si+2];}else{const x0=Math.floor(srcX),y0=Math.floor(srcY),x1=Math.min(x0+1,a.width-1),y1=Math.min(y0+1,a.height-1),fx=srcX-x0,fy=srcY-y0,s00=idx(x0,y0,a.width),s10=idx(x1,y0,a.width),s01=idx(x0,y1,a.width),s11=idx(x1,y1,a.width);for(let c=0;c<3;c++){const t0=a.data[s00+c]*(1-fx)+a.data[s10+c]*fx,t1=a.data[s01+c]*(1-fx)+a.data[s11+c]*fx,v=t0*(1-fy)+t1*fy;if(c===0)r=v;else if(c===1)g=v;else b=v;}}const di=idx(x,y,nw);o.data[di]=clampByte(r);o.data[di+1]=clampByte(g);o.data[di+2]=clampByte(b);o.data[di+3]=255;} return o; },
    shear(a,shx,shy){ const o=emptyImageData(a.width,a.height),cx=a.width/2,cy=a.height/2; for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const sx=Math.round((x-cx)-shx*(y-cy)+cx),sy2=Math.round((y-cy)-shy*(x-cx)+cy);if(sx>=0&&sx<a.width&&sy2>=0&&sy2<a.height){const si=idx(sx,sy2,a.width),di=idx(x,y,a.width);o.data[di]=a.data[si];o.data[di+1]=a.data[si+1];o.data[di+2]=a.data[si+2];o.data[di+3]=255;}} return o; },
    flipH(a){ const o=emptyImageData(a.width,a.height); for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const si=idx(a.width-1-x,y,a.width),di=idx(x,y,a.width);o.data[di]=a.data[si];o.data[di+1]=a.data[si+1];o.data[di+2]=a.data[si+2];o.data[di+3]=255;} return o; },
    flipV(a){ const o=emptyImageData(a.width,a.height); for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const si=idx(x,a.height-1-y,a.width),di=idx(x,y,a.width);o.data[di]=a.data[si];o.data[di+1]=a.data[si+1];o.data[di+2]=a.data[si+2];o.data[di+3]=255;} return o; }
  };

  const watermark = {
    embed(host,wm,alpha=30){ const o=copyImageData(host),scX=host.width/wm.width,scY=host.height/wm.height; for(let y=0;y<host.height;y++) for(let x=0;x<host.width;x++){const wx=Math.floor(x/scX),wy=Math.floor(y/scY),wi=idx(wx,wy,wm.width),hi2=idx(x,y,host.width),wg=toGray(wm.data[wi],wm.data[wi+1],wm.data[wi+2])/255;o.data[hi2]=clampByte(host.data[hi2]+alpha*wg);o.data[hi2+1]=clampByte(host.data[hi2+1]+alpha*wg);o.data[hi2+2]=clampByte(host.data[hi2+2]+alpha*wg);o.data[hi2+3]=255;} return o; },
    extract(marked,original,gain=8){ const o=emptyImageData(marked.width,marked.height); for(let i=0;i<marked.data.length;i+=4){const d=clampByte(gain*Math.abs(marked.data[i]-original.data[i]));o.data[i]=o.data[i+1]=o.data[i+2]=d;o.data[i+3]=255;} return o; }
  };

  // ─── SPATIAL FILTERS ──────────────────────────────────
  function convolve(a,kernel){ const kSz=kernel.length,half=Math.floor(kSz/2),o=copyImageData(a); for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){let r=0,g=0,b=0; for(let ky=0;ky<kSz;ky++) for(let kx=0;kx<kSz;kx++){const px=clamp(x+kx-half,0,a.width-1),py=clamp(y+ky-half,0,a.height-1),w2=kernel[ky][kx],i=idx(px,py,a.width);r+=a.data[i]*w2;g+=a.data[i+1]*w2;b+=a.data[i+2]*w2;} const di=idx(x,y,a.width);o.data[di]=clampByte(r);o.data[di+1]=clampByte(g);o.data[di+2]=clampByte(b);o.data[di+3]=255;} return o; }

  const KERNELS = {
    boxBlur3:[[1/9,1/9,1/9],[1/9,1/9,1/9],[1/9,1/9,1/9]],
    gaussian3:[[1/16,2/16,1/16],[2/16,4/16,2/16],[1/16,2/16,1/16]],
    gaussian5:(()=>{const k=[[1,4,6,4,1],[4,16,24,16,4],[6,24,36,24,6],[4,16,24,16,4],[1,4,6,4,1]];return k.map(r=>r.map(v=>v/256));})(),
    sharpen:[[0,-1,0],[-1,5,-1],[0,-1,0]],
    sharpen2:[[-1,-1,-1],[-1,9,-1],[-1,-1,-1]],
    edgeSobel:[[-1,-2,-1],[0,0,0],[1,2,1]],
    edgePrewittX:[[-1,0,1],[-1,0,1],[-1,0,1]],
    edgePrewittY:[[-1,-1,-1],[0,0,0],[1,1,1]],
    laplacian4:[[0,-1,0],[-1,4,-1],[0,-1,0]],
    laplacian8:[[-1,-1,-1],[-1,8,-1],[-1,-1,-1]],
    emboss:[[-2,-1,0],[-1,1,1],[0,1,2]],
    motionBlur:(()=>{const k=Array(9).fill(null).map(()=>Array(9).fill(0));for(let i=0;i<9;i++)k[i][i]=1/9;return k;})()
  };

  const filters = {
    apply(a,kName){ return convolve(a,KERNELS[kName]); },
    customKernel(a,k){ return convolve(a,k); },
    unsharpMask(a,amt=1.5){ const bl=convolve(a,KERNELS.gaussian5),o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){o.data[i]=clampByte(a.data[i]+amt*(a.data[i]-bl.data[i]));o.data[i+1]=clampByte(a.data[i+1]+amt*(a.data[i+1]-bl.data[i+1]));o.data[i+2]=clampByte(a.data[i+2]+amt*(a.data[i+2]-bl.data[i+2]));o.data[i+3]=255;} return o; },
    medianFilter(a,size=3){ const half=Math.floor(size/2),o=copyImageData(a); for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const rs=[],gs=[],bs=[]; for(let ky=-half;ky<=half;ky++) for(let kx=-half;kx<=half;kx++){const px=clamp(x+kx,0,a.width-1),py=clamp(y+ky,0,a.height-1),i=idx(px,py,a.width);rs.push(a.data[i]);gs.push(a.data[i+1]);bs.push(a.data[i+2]);} rs.sort((a,b)=>a-b);gs.sort((a,b)=>a-b);bs.sort((a,b)=>a-b);const m=Math.floor(rs.length/2),di=idx(x,y,a.width);o.data[di]=rs[m];o.data[di+1]=gs[m];o.data[di+2]=bs[m];o.data[di+3]=255;} return o; },
    sobelEdge(a){ const gr=intensity.toGrayscale(a),gx=convolve(gr,[[-1,0,1],[-2,0,2],[-1,0,1]]),gy=convolve(gr,[[-1,-2,-1],[0,0,0],[1,2,1]]),o=copyImageData(a); for(let i=0;i<a.data.length;i+=4){const v=clampByte(Math.sqrt(gx.data[i]**2+gy.data[i]**2));o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;} return o; },
    cannySimple(a,lo=50,hi=150){ const sob=filters.sobelEdge(a),o=copyImageData(sob); for(let i=0;i<sob.data.length;i+=4){const v=sob.data[i],e=v>hi?255:v>lo?128:0;o.data[i]=o.data[i+1]=o.data[i+2]=e;o.data[i+3]=255;} return o; }
  };

  const templateMatch = {
    matchSSD(host,tmpl){ let best={x:0,y:0,val:Infinity}; for(let y=0;y<=host.height-tmpl.height;y++) for(let x=0;x<=host.width-tmpl.width;x++){let ssd=0; for(let ty=0;ty<tmpl.height;ty++) for(let tx=0;tx<tmpl.width;tx++){const hi2=idx(x+tx,y+ty,host.width),ti=idx(tx,ty,tmpl.width);ssd+=(host.data[hi2]-tmpl.data[ti])**2+(host.data[hi2+1]-tmpl.data[ti+1])**2+(host.data[hi2+2]-tmpl.data[ti+2])**2;} if(ssd<best.val)best={x,y,val:ssd};} const c=document.createElement('canvas');c.width=host.width;c.height=host.height;const ctx=c.getContext('2d');ctx.putImageData(copyImageData(host),0,0);ctx.strokeStyle='#00e5ff';ctx.lineWidth=3;ctx.strokeRect(best.x,best.y,tmpl.width,tmpl.height);ctx.fillStyle='#00e5ff';ctx.font='bold 12px monospace';ctx.fillText('MATCH',best.x+4,best.y-6);return ctx.getImageData(0,0,c.width,c.height); }
  };

  // ═══════════════════════════════════════════════════════
  //  FAST FFT — Cooley-Tukey Radix-2 DIT
  // ═══════════════════════════════════════════════════════
  function nextPow2(n){ let p=1; while(p<n)p<<=1; return p; }

  function fft1d(re,im,n,invert){
    for(let i=1,j=0;i<n;i++){ let bit=n>>1; for(;j&bit;bit>>=1)j^=bit; j^=bit; if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;} }
    for(let len=2;len<=n;len<<=1){
      const ang=2*Math.PI/len*(invert?1:-1),wRe=Math.cos(ang),wIm=Math.sin(ang);
      for(let i=0;i<n;i+=len){ let curRe=1,curIm=0;
        for(let j=0;j<len/2;j++){ const uRe=re[i+j],uIm=im[i+j],vRe=re[i+j+len/2]*curRe-im[i+j+len/2]*curIm,vIm=re[i+j+len/2]*curIm+im[i+j+len/2]*curRe; re[i+j]=uRe+vRe;im[i+j]=uIm+vIm;re[i+j+len/2]=uRe-vRe;im[i+j+len/2]=uIm-vIm; const nRe=curRe*wRe-curIm*wIm;curIm=curRe*wIm+curIm*wRe;curRe=nRe; }
      }
    }
    if(invert){for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}}
  }

  function fft2d(re,im,W,H,invert){
    const rB=nextPow2(W),rRe=new Float64Array(rB),rIm=new Float64Array(rB);
    for(let y=0;y<H;y++){rRe.fill(0);rIm.fill(0);for(let x=0;x<W;x++){rRe[x]=re[y*W+x];rIm[x]=im[y*W+x];}fft1d(rRe,rIm,rB,invert);for(let x=0;x<W;x++){re[y*W+x]=rRe[x];im[y*W+x]=rIm[x];}}
    const cB=nextPow2(H),cRe=new Float64Array(cB),cIm=new Float64Array(cB);
    for(let x=0;x<W;x++){cRe.fill(0);cIm.fill(0);for(let y=0;y<H;y++){cRe[y]=re[y*W+x];cIm[y]=im[y*W+x];}fft1d(cRe,cIm,cB,invert);for(let y=0;y<H;y++){re[y*W+x]=cRe[y];im[y*W+x]=cIm[y];}}
  }

  const fourier = {
    _compute(a){ const gr=intensity.toGrayscale(a),W=gr.width,H=gr.height,re=new Float64Array(W*H),im=new Float64Array(W*H); for(let i=0,j=0;i<gr.data.length;i+=4,j++)re[j]=gr.data[i]; fft2d(re,im,W,H,false); return {re,im,W,H}; },
    spectrum(a){ const {re,im,W,H}=fourier._compute(a);let maxMag=0;const mag=new Float64Array(W*H); for(let i=0;i<W*H;i++){mag[i]=Math.log1p(Math.sqrt(re[i]**2+im[i]**2));if(mag[i]>maxMag)maxMag=mag[i];} const o=emptyImageData(W,H); for(let y=0;y<H;y++) for(let x=0;x<W;x++){const sx=(x+W/2)%W,sy=(y+H/2)%H,v=clampByte(mag[sy*W+sx]/maxMag*255),di=idx(x,y,W);o.data[di]=o.data[di+1]=o.data[di+2]=v;o.data[di+3]=255;} return o; },
    phaseSpectrum(a){ const {re,im,W,H}=fourier._compute(a);const o=emptyImageData(W,H); for(let y=0;y<H;y++) for(let x=0;x<W;x++){const sx=(x+W/2)%W,sy=(y+H/2)%H,i=sy*W+sx,v=clampByte((Math.atan2(im[i],re[i])/Math.PI+1)/2*255),di=idx(x,y,W);o.data[di]=o.data[di+1]=o.data[di+2]=v;o.data[di+3]=255;} return o; },
    _filterAndInverse(a,filterFn){ const gr=intensity.toGrayscale(a),W=gr.width,H=gr.height,re=new Float64Array(W*H),im=new Float64Array(W*H); for(let i=0,j=0;i<gr.data.length;i+=4,j++)re[j]=gr.data[i]; fft2d(re,im,W,H,false); const cx=W/2,cy=H/2; for(let y=0;y<H;y++) for(let x=0;x<W;x++){const sx=(x+cx)%W,sy=(y+cy)%H,i=sy*W+sx,h=filterFn(x,y,W,H);re[i]*=h;im[i]*=h;} fft2d(re,im,W,H,true); const o=emptyImageData(W,H); for(let i=0,j=0;i<o.data.length;i+=4,j++){const v=clampByte(Math.abs(re[j]));o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;} return o; },
    idealLowPass(a,r=30){ return fourier._filterAndInverse(a,(x,y,W,H)=>Math.sqrt((x-W/2)**2+(y-H/2)**2)<=r?1:0); },
    idealHighPass(a,r=30){ return fourier._filterAndInverse(a,(x,y,W,H)=>Math.sqrt((x-W/2)**2+(y-H/2)**2)>=r?1:0); },
    butterworthLP(a,d0=30,n=2){ return fourier._filterAndInverse(a,(x,y,W,H)=>1/(1+Math.pow(Math.sqrt((x-W/2)**2+(y-H/2)**2)/d0,2*n))); },
    butterworthHP(a,d0=30,n=2){ return fourier._filterAndInverse(a,(x,y,W,H)=>1/(1+Math.pow(d0/(Math.sqrt((x-W/2)**2+(y-H/2)**2)||0.001),2*n))); },
    gaussianLP(a,sigma=30){ return fourier._filterAndInverse(a,(x,y,W,H)=>Math.exp(-((x-W/2)**2+(y-H/2)**2)/(2*sigma*sigma))); },
    gaussianHP(a,sigma=30){ return fourier._filterAndInverse(a,(x,y,W,H)=>1-Math.exp(-((x-W/2)**2+(y-H/2)**2)/(2*sigma*sigma))); },
    bandPass(a,lo=20,hi=60){ return fourier._filterAndInverse(a,(x,y,W,H)=>{const d=Math.sqrt((x-W/2)**2+(y-H/2)**2);return(d>=lo&&d<=hi)?1:0;}); },
    bandReject(a,lo=20,hi=60){ return fourier._filterAndInverse(a,(x,y,W,H)=>{const d=Math.sqrt((x-W/2)**2+(y-H/2)**2);return(d<lo||d>hi)?1:0;}); }
  };

  const compression = {
    runLengthEncode(a){ const gr=intensity.toGrayscale(a);let pairs=[],count=1,prev=gr.data[0]; for(let i=4;i<gr.data.length;i+=4){if(gr.data[i]===prev)count++;else{pairs.push([prev,count]);prev=gr.data[i];count=1;}}pairs.push([prev,count]); return{pairs,originalBytes:gr.width*gr.height,encodedPairs:pairs.length,ratio:(gr.width*gr.height/(pairs.length*2)).toFixed(2)}; },
    huffmanEncode(a){ const gr=intensity.toGrayscale(a),freq=new Array(256).fill(0); for(let i=0;i<gr.data.length;i+=4)freq[gr.data[i]]++; const N=gr.width*gr.height,entropy=freq.reduce((s,f)=>{if(!f)return s;const p=f/N;return s-p*Math.log2(p);},0); return{entropy:entropy.toFixed(4),uniqueSymbols:freq.filter(f=>f>0).length,topFreq:freq.map((f,i)=>({v:i,f})).sort((a,b)=>b.f-a.f).slice(0,8)}; },
    pcaInfo(a){ const gr=intensity.toGrayscale(a),N=gr.width*gr.height;let mean=0;for(let i=0;i<gr.data.length;i+=4)mean+=gr.data[i];mean/=N;let variance=0;for(let i=0;i<gr.data.length;i+=4)variance+=(gr.data[i]-mean)**2;variance/=N;return{mean:mean.toFixed(2),variance:variance.toFixed(2),std:Math.sqrt(variance).toFixed(2)}; },
    jpegQuality(a,quality=50){ const c=document.createElement('canvas');c.width=a.width;c.height=a.height;const ctx=c.getContext('2d');ctx.putImageData(a,0,0);return new Promise(res=>{c.toBlob(blob=>{const url=URL.createObjectURL(blob),img=new Image();img.onload=()=>{ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(img,0,0);res({imgData:ctx.getImageData(0,0,c.width,c.height),size:blob.size});};img.src=url;},'image/jpeg',quality/100);}); }
  };

  function gaussRand(m,s){return m+s*Math.sqrt(-2*Math.log(Math.random()))*Math.cos(2*Math.PI*Math.random());}
  const restoration = {
    addGaussianNoise(a,sigma=25){const o=copyImageData(a);for(let i=0;i<a.data.length;i+=4){const n=gaussRand(0,sigma);o.data[i]=clampByte(a.data[i]+n);o.data[i+1]=clampByte(a.data[i+1]+n);o.data[i+2]=clampByte(a.data[i+2]+n);o.data[i+3]=255;}return o;},
    addSaltPepper(a,d=0.05){const o=copyImageData(a);for(let i=0;i<a.data.length;i+=4){if(Math.random()<d){const v=Math.random()<.5?0:255;o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;}}return o;},
    wienerFilter(a,noise=0.01){const bl=convolve(a,KERNELS.gaussian3),o=copyImageData(a);for(let i=0;i<a.data.length;i+=4){const d=a.data[i]-bl.data[i],k=Math.max(0,1-noise/(d*d/255+noise));o.data[i]=clampByte(bl.data[i]+k*d);o.data[i+1]=clampByte(bl.data[i+1]+k*(a.data[i+1]-bl.data[i+1]));o.data[i+2]=clampByte(bl.data[i+2]+k*(a.data[i+2]-bl.data[i+2]));o.data[i+3]=255;}return o;},
    leastSquareFilter(a){return convolve(a,KERNELS.sharpen);}
  };

  const reconstruction = {
    backProjection(a,numAngles=36){ const gr=intensity.toGrayscale(a),N=Math.min(gr.width,gr.height),cx=N/2,cy=N/2,acc=new Float64Array(N*N);let max=0; for(let ai=0;ai<numAngles;ai++){const theta=ai*Math.PI/numAngles,cos=Math.cos(theta),sin=Math.sin(theta),proj=new Float64Array(N*2); for(let y=0;y<gr.height;y++) for(let x=0;x<gr.width;x++){const t=Math.round((x-cx)*cos+(y-cy)*sin+N);if(t>=0&&t<N*2)proj[t]+=gr.data[idx(x,y,gr.width)];} for(let y=0;y<N;y++) for(let x=0;x<N;x++){const t=Math.round((x-cx)*cos+(y-cy)*sin+N);if(t>=0&&t<N*2){acc[y*N+x]+=proj[t];if(acc[y*N+x]>max)max=acc[y*N+x];}}} const o=emptyImageData(N,N); for(let i=0;i<N*N;i++){const v=clampByte(acc[i]/max*255);o.data[i*4]=o.data[i*4+1]=o.data[i*4+2]=v;o.data[i*4+3]=255;} return o; }
  };

  // ═══════════════════════════════════════════════════════
  //  AI STUDIO — Pure DIP Techniques (No API needed)
  // ═══════════════════════════════════════════════════════
  const aiStudio = {

    ghibli(a){
      let o=filters.medianFilter(a,3);
      o=convolve(o,KERNELS.gaussian5);
      const out=copyImageData(o);
      for(let i=0;i<out.data.length;i+=4){
        const r=o.data[i],g=o.data[i+1],b=o.data[i+2],gray=0.299*r+0.587*g+0.114*b;
        let nr=clampByte(gray+(r-gray)*1.6),ng=clampByte(gray+(g-gray)*1.6),nb=clampByte(gray+(b-gray)*1.6);
        nr=clampByte(Math.pow(nr/255,0.85)*255*1.05); ng=clampByte(Math.pow(ng/255,0.85)*255*1.08); nb=clampByte(Math.pow(nb/255,0.88)*255*0.90);
        out.data[i]=nr;out.data[i+1]=ng;out.data[i+2]=nb;out.data[i+3]=255;
      }
      const edges=filters.sobelEdge(o);
      for(let i=0;i<out.data.length;i+=4){const ev=edges.data[i];if(ev>60){const f=Math.min(1,ev/200);out.data[i]=clampByte(out.data[i]*(1-f*0.5));out.data[i+1]=clampByte(out.data[i+1]*(1-f*0.5));out.data[i+2]=clampByte(out.data[i+2]*(1-f*0.5));}}
      return out;
    },

    cyberpunk(a){
      const sc=v=>clampByte(255/(1+Math.exp(-0.05*(v-128))));
      const o=copyImageData(a);
      for(let i=0;i<a.data.length;i+=4){
        const r=sc(a.data[i]),g=sc(a.data[i+1]),b=sc(a.data[i+2]),gray=0.299*r+0.587*g+0.114*b;
        if(gray<100){o.data[i]=clampByte(r+40);o.data[i+1]=clampByte(g*0.7);o.data[i+2]=clampByte(b+60);}
        else if(gray>160){o.data[i]=clampByte(r*0.85);o.data[i+1]=clampByte(g+30);o.data[i+2]=clampByte(b+50);}
        else{o.data[i]=clampByte(r+20);o.data[i+1]=clampByte(g*0.8);o.data[i+2]=clampByte(b+40);}
        o.data[i+3]=255;
      }
      return filters.unsharpMask(o,0.6);
    },

    anime(a){
      const W = a.width, H = a.height;

      // ── Step 1: Bilateral-like smoothing (preserve edges, flatten regions)
      // Use 2 passes of median + 1 gaussian — mimics bilateral
      let smooth = DIP.filters.medianFilter(a, 5);
      smooth = DIP.filters.medianFilter(smooth, 3);
      smooth = DIP.filters.apply(smooth, 'gaussian3');

      // ── Step 2: Cel-shading — quantize each channel to discrete steps
      // Use 6 steps for RGB (more than before = softer gradients)
      const STEPS = 6;
      const cel = DIP.copyImageData(smooth);
      for(let i = 0; i < cel.data.length; i += 4){
        cel.data[i]   = Math.round(smooth.data[i]   / 255 * STEPS) / STEPS * 255;
        cel.data[i+1] = Math.round(smooth.data[i+1] / 255 * STEPS) / STEPS * 255;
        cel.data[i+2] = Math.round(smooth.data[i+2] / 255 * STEPS) / STEPS * 255;
        cel.data[i+3] = 255;
      }

      // ── Step 3: Vibrant saturation boost (convert to HSL-like and boost S)
      const vibrant = DIP.copyImageData(cel);
      for(let i = 0; i < vibrant.data.length; i += 4){
        const r = cel.data[i] / 255, g = cel.data[i+1] / 255, b = cel.data[i+2] / 255;
        const max = Math.max(r,g,b), min = Math.min(r,g,b), delta = max - min;
        const L = (max + min) / 2;
        let S = delta === 0 ? 0 : delta / (1 - Math.abs(2*L - 1));
        // boost saturation by 1.7x, cap at 1
        S = Math.min(1, S * 1.7);
        // reconstruct RGB from boosted S
        const C = (1 - Math.abs(2*L - 1)) * S;
        const H2 = delta === 0 ? 0 : max === r ? ((g-b)/delta % 6) : max === g ? (b-r)/delta + 2 : (r-g)/delta + 4;
        const X = C * (1 - Math.abs(H2 % 2 - 1)), m = L - C/2;
        let rr=0,gg=0,bb=0;
        if(H2 < 1){rr=C;gg=X;}else if(H2<2){rr=X;gg=C;}else if(H2<3){gg=C;bb=X;}else if(H2<4){gg=X;bb=C;}else if(H2<5){rr=X;bb=C;}else{rr=C;bb=X;}
        vibrant.data[i]   = DIP.clampByte((rr+m)*255);
        vibrant.data[i+1] = DIP.clampByte((gg+m)*255);
        vibrant.data[i+2] = DIP.clampByte((bb+m)*255);
        vibrant.data[i+3] = 255;
      }

      // ── Step 4: Multi-scale ink lines
      // Combine Sobel on original + Laplacian on smoothed for richer line art
      const sobelEdges  = DIP.filters.sobelEdge(a);
      const lapEdges    = DIP.filters.apply(DIP.intensity.toGrayscale(smooth), 'laplacian8');

      const out = DIP.copyImageData(vibrant);
      for(let i = 0; i < out.data.length; i += 4){
        const sv = sobelEdges.data[i];
        const lv = Math.abs(lapEdges.data[i] - 128);   // center laplacian around 0
        const edgeStrength = Math.min(255, sv * 0.7 + lv * 0.5);

        if(edgeStrength > 35){
          // Ink: dark lines, opacity based on edge strength
          const ink = Math.min(1, (edgeStrength - 35) / 160);
          const darkR = DIP.clampByte(vibrant.data[i]   * 0.15);
          const darkG = DIP.clampByte(vibrant.data[i+1] * 0.15);
          const darkB = DIP.clampByte(vibrant.data[i+2] * 0.15);
          out.data[i]   = DIP.clampByte(vibrant.data[i]   * (1 - ink) + darkR * ink);
          out.data[i+1] = DIP.clampByte(vibrant.data[i+1] * (1 - ink) + darkG * ink);
          out.data[i+2] = DIP.clampByte(vibrant.data[i+2] * (1 - ink) + darkB * ink);
        }
        out.data[i+3] = 255;
      }

      // ── Step 5: Subtle specular highlight on bright areas (rim light / shine)
      for(let y = 1; y < H-1; y++) for(let x = 1; x < W-1; x++){
        const i = (y*W+x)*4;
        const gray = DIP.toGray(out.data[i], out.data[i+1], out.data[i+2]);
        if(gray > 190){
          const shine = (gray - 190) / 65;  // 0..1
          out.data[i]   = DIP.clampByte(out.data[i]   + 40 * shine);
          out.data[i+1] = DIP.clampByte(out.data[i+1] + 35 * shine);
          out.data[i+2] = DIP.clampByte(out.data[i+2] + 20 * shine);
        }
      }

      return out;
    },

    oilPainting(a,radius=4,levels=20){
      const o=emptyImageData(a.width,a.height);
      for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){
        const bins=Array.from({length:levels},()=>({r:0,g:0,b:0,count:0}));
        for(let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++){const px=clamp(x+dx,0,a.width-1),py=clamp(y+dy,0,a.height-1),pi=idx(px,py,a.width),intens=Math.floor(toGray(a.data[pi],a.data[pi+1],a.data[pi+2])/255*(levels-1));bins[intens].r+=a.data[pi];bins[intens].g+=a.data[pi+1];bins[intens].b+=a.data[pi+2];bins[intens].count++;}
        const best=bins.reduce((b,c)=>c.count>b.count?c:b,bins[0]);
        const di=idx(x,y,a.width);o.data[di]=clampByte(best.r/best.count);o.data[di+1]=clampByte(best.g/best.count);o.data[di+2]=clampByte(best.b/best.count);o.data[di+3]=255;
      }
      return o;
    },

    vintage(a){
      const o=copyImageData(a);
      for(let i=0;i<a.data.length;i+=4){
        const r=a.data[i],g=a.data[i+1],b=a.data[i+2];
        const grain=(Math.random()-0.5)*25;
        o.data[i]=clampByte((r*0.393+g*0.769+b*0.189)*0.85+30+grain);
        o.data[i+1]=clampByte((r*0.349+g*0.686+b*0.168)*0.85+25+grain);
        o.data[i+2]=clampByte((r*0.272+g*0.534+b*0.131)*0.85+20+grain);
        o.data[i+3]=255;
      }
      const cx=a.width/2,cy=a.height/2,maxD=Math.sqrt(cx*cx+cy*cy);
      for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){const d=Math.sqrt((x-cx)**2+(y-cy)**2)/maxD,v=1-Math.pow(d,1.5)*0.8,di=idx(x,y,a.width);o.data[di]=clampByte(o.data[di]*v);o.data[di+1]=clampByte(o.data[di+1]*v);o.data[di+2]=clampByte(o.data[di+2]*v);}
      return o;
    },

    popArt(a){
      const pal=[[255,0,60],[255,220,0],[0,80,255],[255,120,0],[0,200,80],[200,0,220]];
      const o=copyImageData(a);
      for(let i=0;i<a.data.length;i+=4){const gray=toGray(a.data[i],a.data[i+1],a.data[i+2]),lv=gray<85?0:gray<170?2:4;o.data[i]=pal[lv%pal.length][0];o.data[i+1]=pal[(lv+2)%pal.length][1];o.data[i+2]=pal[(lv+4)%pal.length][2];o.data[i+3]=255;}
      const edges=filters.sobelEdge(a);
      for(let i=0;i<o.data.length;i+=4)if(edges.data[i]>80){o.data[i]=o.data[i+1]=o.data[i+2]=0;}
      return o;
    },

    ukiyoe(a){
      const pal=[[220,195,140],[180,130,90],[80,110,160],[180,70,70],[240,230,200],[50,80,50]];
      const o=copyImageData(a);
      for(let i=0;i<a.data.length;i+=4){const r=a.data[i],g=a.data[i+1],b=a.data[i+2];let best=0,bestD=Infinity;pal.forEach(([pr,pg,pb],pi)=>{const d=(r-pr)**2+(g-pg)**2+(b-pb)**2;if(d<bestD){bestD=d;best=pi;}});o.data[i]=pal[best][0];o.data[i+1]=pal[best][1];o.data[i+2]=pal[best][2];o.data[i+3]=255;}
      const edges=filters.cannySimple(a,40,90);
      for(let i=0;i<o.data.length;i+=4)if(edges.data[i]>100){o.data[i]=40;o.data[i+1]=20;o.data[i+2]=10;}
      return o;
    },

    sketch(a){
      const gr=intensity.toGrayscale(a),inv=arithmetic.not(gr),bl=convolve(inv,KERNELS.gaussian5),o=copyImageData(gr);
      for(let i=0;i<gr.data.length;i+=4){const d=255-bl.data[i],v=d===0?255:clampByte(gr.data[i]*255/d);o.data[i]=o.data[i+1]=o.data[i+2]=v;o.data[i+3]=255;}
      return o;
    },

    watercolor(a){
      let o=filters.medianFilter(a,3);o=convolve(o,KERNELS.gaussian3);o=convolve(o,KERNELS.gaussian3);
      for(let i=0;i<o.data.length;i+=4){const gr=toGray(o.data[i],o.data[i+1],o.data[i+2]);o.data[i]=clampByte(gr+(o.data[i]-gr)*0.7);o.data[i+1]=clampByte(gr+(o.data[i+1]-gr)*0.7);o.data[i+2]=clampByte(gr+(o.data[i+2]-gr)*0.7);}
      const edges=filters.sobelEdge(a);
      for(let i=0;i<o.data.length;i+=4){if(edges.data[i]>30){const f=Math.min(1,edges.data[i]/200);o.data[i]=clampByte(o.data[i]+(255-o.data[i])*f*0.4);o.data[i+1]=clampByte(o.data[i+1]+(255-o.data[i+1])*f*0.4);o.data[i+2]=clampByte(o.data[i+2]+(255-o.data[i+2])*f*0.3);}}
      return o;
    },

    neonGlow(a){
      const edges=filters.sobelEdge(a),o=emptyImageData(a.width,a.height);
      for(let y=0;y<a.height;y++) for(let x=0;x<a.width;x++){
        const i=idx(x,y,a.width),ev=edges.data[i],phase=((x+y)*0.05)%(2*Math.PI);
        if(ev>30){o.data[i]=clampByte(ev*1.2+Math.sin(phase)*60);o.data[i+1]=clampByte(ev*0.4+Math.sin(phase+2)*60);o.data[i+2]=clampByte(ev+Math.cos(phase)*80);}
        else{o.data[i]=clampByte(a.data[i]*0.15);o.data[i+1]=clampByte(a.data[i+1]*0.1);o.data[i+2]=clampByte(a.data[i+2]*0.2);}
        o.data[i+3]=255;
      }
      return o;
    },

    infrared(a){
      const o=copyImageData(a);
      for(let i=0;i<a.data.length;i+=4){const gray=toGray(a.data[i],a.data[i+1],a.data[i+2]);o.data[i]=clampByte(gray>128?(gray-128)*2:0);o.data[i+1]=clampByte(gray>64&&gray<192?(gray-64):gray>192?255:0);o.data[i+2]=clampByte(gray<128?(128-gray)*2:0);o.data[i+3]=255;}
      return o;
    },

    objectDetect(a){
      const W=a.width,H=a.height,edges=filters.sobelEdge(a),thresh=intensity.threshold(edges,60);
      const labels=new Int32Array(W*H).fill(-1);let nextLabel=0;const rects=[];
      for(let y=0;y<H;y++) for(let x=0;x<W;x++){
        if(thresh.data[idx(x,y,W)]===255&&labels[y*W+x]===-1){
          let minX=x,maxX=x,minY=y,maxY=y,count=0;
          const queue=[[x,y]];labels[y*W+x]=nextLabel;
          while(queue.length){const [cx2,cy2]=queue.shift();count++;if(cx2<minX)minX=cx2;if(cx2>maxX)maxX=cx2;if(cy2<minY)minY=cy2;if(cy2>maxY)maxY=cy2;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx2+dx,ny=cy2+dy;if(nx>=0&&nx<W&&ny>=0&&ny<H&&labels[ny*W+nx]===-1&&thresh.data[idx(nx,ny,W)]===255){labels[ny*W+nx]=nextLabel;queue.push([nx,ny]);}}}
          if(count>80)rects.push({label:nextLabel,minX,maxX,minY,maxY,count});nextLabel++;
        }
      }
      const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d');ctx.putImageData(copyImageData(a),0,0);
      const colors=['#00e5ff','#f59e0b','#22c55e','#ef4444','#7c3aed','#f97316'];
      const topRects=rects.sort((a,b)=>b.count-a.count).slice(0,10);
      topRects.forEach((r,i)=>{const col=colors[i%colors.length],pw=r.maxX-r.minX,ph=r.maxY-r.minY,lbl=`Obj ${i+1} (${pw}×${ph})`;ctx.strokeStyle=col;ctx.lineWidth=2;ctx.strokeRect(r.minX,r.minY,pw,ph);ctx.fillStyle=col;ctx.font='bold 11px monospace';ctx.fillRect(r.minX,r.minY-17,lbl.length*7+4,16);ctx.fillStyle='#000';ctx.fillText(lbl,r.minX+2,r.minY-4);});
      const txt=`Detected ${topRects.length} object region(s):\n`+topRects.map((r,i)=>`  Obj ${i+1}: pos(${r.minX},${r.minY}) size=${r.maxX-r.minX}×${r.maxY-r.minY} area=${r.count}px`).join('\n');
      return{imgData:ctx.getImageData(0,0,W,H),text:txt};
    }
  };

  return {arithmetic,intensity,binary,geometric,watermark,filters,KERNELS,templateMatch,fourier,compression,reconstruction,restoration,aiStudio,getImageData,putImageData,copyImageData,emptyImageData,toGray,clampByte,clamp,convolve};
})();
