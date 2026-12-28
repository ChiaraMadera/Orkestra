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

export const DEFAULT_PLACEHOLDER = 'Describí la clase, función o requerimiento a generar...';

export const CODE_PRESETS: readonly PromptPreset[] = [
  {
    label: 'Clase Money inmutable',
    prompt:
      'Crea un record Java Money(BigDecimal amount, Currency currency) inmutable con suma, resta y validación de misma moneda.',
  },
  {
    label: 'Validador de CUIT',
    prompt:
      'Implementa una clase Java CuitValidator que valide formato y dígito verificador de un CUIT argentino.',
  },
  {
    label: 'RateLimiter en memoria',
    prompt:
      'Implementa un RateLimiter thread-safe en Java usando ventana fija por clave con límite configurable por minuto.',
  },
];

export const BUGFIX_PRESETS: readonly PromptPreset[] = [
  {
    label: 'NullPointerException en descuento',
    prompt: `Falla al calcular el total de un pedido de un cliente sin categoría.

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
    label: 'IndexOutOfBounds en paginación',
    prompt: `La última página del listado de productos explota cuando el total no es múltiplo del tamaño de página.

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
    label: 'ConcurrentModification al limpiar carrito',
    prompt: `Al quitar los ítems sin stock del carrito se corta la operación.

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
    label: 'Recuperar contraseña',
    prompt:
      'Los usuarios de la app de home banking tienen que poder recuperar su contraseña sin llamar al call center. ' +
      'Deben validar su identidad con DNI y un código enviado por SMS al celular registrado, el código vence a los 5 minutos ' +
      'y después de 3 intentos fallidos la cuenta queda bloqueada por 30 minutos. La nueva contraseña no puede repetir las últimas 3.',
  },
  {
    label: 'Turnos en consultorio',
    prompt:
      'Un consultorio médico quiere que los pacientes reserven turnos online. El paciente elige especialidad, profesional y ' +
      'horario disponible; recibe un mail de confirmación y un recordatorio 24 horas antes. Puede cancelar hasta 12 horas antes ' +
      'sin penalidad. La recepcionista necesita ver la agenda del día y marcar ausentes.',
  },
  {
    label: 'Carrito con cupones',
    prompt:
      'En la tienda online queremos que el cliente pueda aplicar un cupón de descuento en el carrito. Cada cupón tiene fecha de ' +
      'vencimiento, monto mínimo de compra y puede ser de porcentaje o de monto fijo. Solo se acepta un cupón por compra y ' +
      'el administrador tiene que poder crear y desactivar cupones.',
  },
];

const CODE: TargetPresets = { placeholder: DEFAULT_PLACEHOLDER, presets: CODE_PRESETS };
const BUGFIX: TargetPresets = {
  placeholder: 'Pegá el código Java con el error y su stack trace completo...',
  presets: BUGFIX_PRESETS,
};
const USER_STORIES: TargetPresets = {
  placeholder: 'Describí el requerimiento de producto: quién lo usa, qué necesita y qué reglas aplica...',
  presets: USER_STORIES_PRESETS,
};
const CODE_INPUT: TargetPresets = {
  placeholder: 'Pegá el código Java a procesar...',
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
    placeholder: 'Pegá el requerimiento y las historias de usuario para escribir los escenarios Gherkin...',
    presets: [],
  },
};

const DEFAULT_TARGET: TargetPresets = { placeholder: DEFAULT_PLACEHOLDER, presets: [] };

/** Placeholder and examples for a target key; unknown targets get a generic placeholder and no examples. */
export function presetsFor(key: string): TargetPresets {
  return Object.hasOwn(PRESETS_BY_TARGET, key) ? PRESETS_BY_TARGET[key] : DEFAULT_TARGET;
}
