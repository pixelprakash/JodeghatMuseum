namespace Jodeghat
{
    // Anything the tour pointer can hover and select: hotspots and panel buttons.
    public interface IPointerTarget
    {
        void OnHoverEnter();
        void OnHoverExit();
        void OnSelect();
    }
}
