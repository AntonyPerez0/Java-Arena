import java.util.Random;
import javafx.geometry.Point2D;
import javafx.scene.paint.Color;
import javafx.scene.shape.Polygon;

/** A rock: a polygon of five corners at random distances, turning as it moves. */
public class Asteroid extends Character {
    private final double rotationalMovement;

    public Asteroid(Random random, int x, int y) {
        super(rock(random), x, y);
        getShape().setFill(Color.GRAY);
        getShape().setRotate(random.nextInt(360));
        int speed = 1 + random.nextInt(10);
        for (int i = 0; i < speed; i++) {
            accelerate();
        }
        rotationalMovement = 0.5 - random.nextDouble();
    }

    /** Corners one fifth of a turn apart around the middle, each at its own distance from it. */
    private static Polygon rock(Random random) {
        Polygon outline = new Polygon();
        int radius = 11 + random.nextInt(9);
        for (int corner = 0; corner < 5; corner++) {
            double turn = Math.toRadians(72 * corner);
            double distance = radius + random.nextDouble() * 4 - 2;
            outline.getPoints().add(distance * Math.cos(turn));
            outline.getPoints().add(distance * Math.sin(turn));
        }
        return outline;
    }

    @Override
    public void move() {
        super.move();
        getShape().setRotate(getShape().getRotate() + rotationalMovement);
    }

    /** Where it is, rounded for printing. */
    public Point2D where() {
        return new Point2D(Math.round(getShape().getTranslateX()), Math.round(getShape().getTranslateY()));
    }
}
