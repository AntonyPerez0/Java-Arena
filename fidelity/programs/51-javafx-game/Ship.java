import javafx.scene.shape.Polygon;

/** The ship: a dart with a notch in its back, pointing right. */
public class Ship extends Character {
    public Ship(int x, int y) {
        super(new Polygon(11, 0, -6, 6, -3, 0, -6, -6), x, y);
    }
}
