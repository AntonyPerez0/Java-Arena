/**
 * A growing list on top of an array. The array is made as an Object[] and cast, so javac prints its
 * note about unchecked operations (no @SuppressWarnings here), and the program still runs.
 */
public class OwnList<T> {
    private T[] slots = (T[]) new Object[2];
    private int count;

    public void add(T item) {
        if (count == slots.length) {
            T[] bigger = (T[]) new Object[count + count / 2];
            System.arraycopy(slots, 0, bigger, 0, count);
            slots = bigger;
        }
        slots[count++] = item;
    }

    /** Takes out the first item equal to this one; the items after it move one place down. */
    public void remove(T item) {
        int at = indexOf(item);
        if (at != -1) {
            count--;
            System.arraycopy(slots, at + 1, slots, at, count - at);
            slots[count] = null;
        }
    }

    public int indexOf(T item) {
        int at = 0;
        while (at < count && !slots[at].equals(item)) {
            at++;
        }
        return at == count ? -1 : at;
    }

    public boolean contains(T item) {
        return indexOf(item) != -1;
    }

    public T value(int position) {
        if (position >= 0 && position < count) {
            return slots[position];
        }
        throw new ArrayIndexOutOfBoundsException("no item at " + position + ": the list has " + count);
    }

    public int size() {
        return count;
    }

    public int capacity() {
        return slots.length;
    }

    // Gives out the array itself: an Object[], whatever T is.
    public T[] rawValues() {
        return slots;
    }

    @Override
    public String toString() {
        String text = "";
        for (int i = 0; i < count; i++) {
            text += (i == 0 ? "" : ", ") + slots[i];
        }
        return "[" + text + "]";
    }
}
