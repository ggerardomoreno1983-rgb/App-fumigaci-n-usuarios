// Pregunta antes de salir donde el sistema lo permite (Android y computadora; iPhone no).
(function(){
if(/iPhone|iPad|iPod/i.test(navigator.userAgent))return;
if(!/Android/i.test(navigator.userAgent)){
 // En computadora la ventana es la del navegador y su texto no se puede cambiar.
 addEventListener('beforeunload',e=>{e.preventDefault();e.returnValue=''});
 return;
}
// Android: botón "Atrás". Chrome solo lo respeta después de que la persona toca la pantalla.
let armed=false,asking=false;
const arm=()=>{if(!armed&&!asking){history.pushState({verger:1},'');armed=true}};
addEventListener('pointerup',arm,true);addEventListener('keydown',arm,true);
addEventListener('popstate',async()=>{
 if(!armed)return;armed=false;asking=true;
 const leave=await uiConfirm(tr('¿Quieres salir del programa?','Do you want to leave the app?'));
 asking=false;
 if(leave)history.back();else arm();
});
})();
