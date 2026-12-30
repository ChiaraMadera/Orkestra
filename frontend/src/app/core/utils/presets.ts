/** A quick example that fills the prompt textarea. */
export interface PromptPreset {
  label: string;
  prompt: string;
}

/** Composer copy for one target: the textarea placeholder and its "Ejemplos" list. */
export interface TargetPresets {
  placeholder: string;
  presets: readonly PromptPreset[];
}

/** Prefix of agent keys in {@link PRESETS_BY_TARGET} (same convention as agent runs). */
export const AGENT_KEY_PREFIX = 'agent:';

/** Key of a target in {@link PRESETS_BY_TARGET}: the pipeline id, or `agent:<agentId>`. */
export function targetKey(mode: 'pipeline' | 'agent', id: string): string {
  return mode === 'agent' ? `${AGENT_KEY_PREFIX}${id}` : id;
}

export const DEFAULT_PLACEHOLDER = 'Describe the class, function, or requirement to generate...';

export const CODE_PRESETS: readonly PromptPreset[] = [
  {
    label: 'Immutable Money class',
    prompt:
      'Create an immutable Java record Money(BigDecimal amount, Currency currency) with addition, subtraction, and same-currency validation.',
  },
  {
    label: 'CUIT validator',
    prompt:
      'Implement a Java class CuitValidator that validates the format and check digit of an Argentine CUIT.',
  },
  {
    label: 'In-memory RateLimiter',
    prompt:
      'Implement a thread-safe RateLimiter in Java using a fixed window per key with a configurable limit per minute.',
  },
];

export const BUGFIX_PRESETS: readonly PromptPreset[] = [
  {
    label: 'NullPointerException in discount',
    prompt: `Fails when calculating the total of an order for a customer without a category.

public class OrderService {
    private final Map<String, Customer> customers;

    public OrderService(Map<String, Customer> customers) {
        this.customers = customers;
    }

    public BigDecimal total(Order order) {
        Customer customer = customers.get(order.customerId());
        BigDecimal discount = customer.category().discount();
        return order.subtotal().subtract(order.subtotal().multiply(discount));
    }
}

Exception in thread "main" java.lang.NullPointerException: Cannot invoke "Category.discount()" because the return value of "Customer.category()" is null
    at com.acme.orders.OrderService.total(OrderService.java:12)
    at com.acme.orders.CheckoutController.checkout(CheckoutController.java:41)
    at com.acme.orders.Main.main(Main.java:18)`,
  },
  {
    label: 'IndexOutOfBounds in pagination',
    prompt: `The last page of the product list crashes when the total count is not a multiple of the page size.

public class Paginator<T> {
    public List<T> page(List<T> items, int pageNumber, int pageSize) {
        int from = pageNumber * pageSize;
        int to = from + pageSize;
        List<T> result = new ArrayList<>();
        for (int i = from; i <= to; i++) {
            result.add(items.get(i));
        }
        return result;
    }
}

Exception in thread "main" java.lang.IndexOutOfBoundsException: Index 10 out of bounds for length 10
    at java.base/jdk.internal.util.Preconditions.outOfBounds(Preconditions.java:100)
    at java.base/java.util.ArrayList.get(ArrayList.java:427)
    at com.acme.catalog.Paginator.page(Paginator.java:8)
    at com.acme.catalog.ProductController.list(ProductController.java:27)`,
  },
  {
    label: 'ConcurrentModification clearing cart',
    prompt: `Removing out-of-stock items from the cart aborts the operation.

public class Cart {
    private final List<CartItem> items = new ArrayList<>();

    public void removeOutOfStock() {
        for (CartItem item : items) {
            if (item.stock() == 0) {
                items.remove(item);
            }
        }
    }
}

Exception in thread "main" java.util.ConcurrentModificationException
    at java.base/java.util.ArrayList$Itr.checkForComodification(ArrayList.java:1095)
    at java.base/java.util.ArrayList$Itr.next(ArrayList.java:1049)
    at com.acme.cart.Cart.removeOutOfStock(Cart.java:6)
    at com.acme.cart.CartService.refresh(CartService.java:33)`,
  },
];

export const USER_STORIES_PRESETS: readonly PromptPreset[] = [
  {
    label: 'Password recovery',
    prompt:
      'Home banking app users must be able to recover their password without calling the call center. ' +
      'They must verify their identity with their national ID and an SMS code sent to their registered phone; the code expires after 5 minutes ' +
      'and after 3 failed attempts the account is locked for 30 minutes. The new password cannot repeat the last 3.',
  },
  {
    label: 'Clinic appointments',
    prompt:
      'A medical clinic wants patients to book appointments online. The patient selects specialty, doctor, and ' +
      'available time slot; receives a confirmation email and a reminder 24 hours in advance. They can cancel up to 12 hours before ' +
      'without penalty. The receptionist needs to view the daily schedule and mark no-shows.',
  },
  {
    label: 'Cart with coupons',
    prompt:
      'In the online store, customers should be able to apply a discount coupon in the cart. Each coupon has an ' +
      'expiration date, a minimum purchase amount, and can be a percentage or a fixed amount. Only one coupon is accepted per purchase, and ' +
      'the administrator must be able to create and deactivate coupons.',
  },
];

const CODE: TargetPresets = { placeholder: DEFAULT_PLACEHOLDER, presets: CODE_PRESETS };
const BUGFIX: TargetPresets = {
  placeholder: 'Paste the Java code with the error and its full stack trace...',
  presets: BUGFIX_PRESETS,
};
const USER_STORIES: TargetPresets = {
  placeholder: 'Describe the product requirement: who uses it, what they need, and which rules apply...',
  presets: USER_STORIES_PRESETS,
};
const CODE_INPUT: TargetPresets = {
  placeholder: 'Paste the Java code to process...',
  presets: [],
};

/** Composer copy per target, keyed by pipeline id or `agent:<agentId>` (see {@link targetKey}). */
export const PRESETS_BY_TARGET: Readonly<Record<string, TargetPresets>> = {
  'code-dev-pipeline': CODE,
  'bugfix-pipeline': BUGFIX,
  'user-stories-pipeline': USER_STORIES,
  'agent:code-generator': CODE,
  'agent:bug-diagnoser': BUGFIX,
  'agent:bug-fixer': BUGFIX,
  'agent:story-writer': USER_STORIES,
  'agent:test-generator': CODE_INPUT,
  'agent:code-reviewer': CODE_INPUT,
  'agent:gherkin-writer': {
    placeholder: 'Paste the requirement and user stories to write the Gherkin scenarios...',
    presets: [],
  },
};

const DEFAULT_TARGET: TargetPresets = { placeholder: DEFAULT_PLACEHOLDER, presets: [] };

/** Placeholder and examples for a target key; unknown targets get a generic placeholder and no examples. */
export function presetsFor(key: string): TargetPresets {
  return Object.hasOwn(PRESETS_BY_TARGET, key) ? PRESETS_BY_TARGET[key] : DEFAULT_TARGET;
}
