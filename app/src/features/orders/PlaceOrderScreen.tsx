/**
 * Navratna — Place Order Screen
 * Product catalog with SEARCH BAR and cart functionality.
 * On "Place Order", saves items to shared orderStore so ReviewVisit can display them.
 */
import React, { useState, useMemo, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    TextInput,
    ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from '../../theme';
import { Header, useToast } from '../../components';
import { useOrderStore, useConfigStore } from '../../store';
import { productsApi } from '../../services/productsApi';
import { ordersApi } from '../../services/ordersApi';
import { useSyncStore } from '../../services/SyncService';
import type { RootStackParamList } from '../../navigation/types';
import type { Product } from '../../types';

type Route = RouteProp<RootStackParamList, 'PlaceOrder'>;

export function PlaceOrderScreen() {
    const navigation = useNavigation();
    const route = useRoute<Route>();
    const { salonId, salonName } = route.params;
    const insets = useSafeAreaInsets();
    const setOrderItems = useOrderStore((s) => s.setItems);
    const clearOrder = useOrderStore((s) => s.clearOrder);
    const { show } = useToast();

    const { productCategories } = useConfigStore();
    const [products, setProducts] = useState<Product[]>([]);
    const [productsLoading, setProductsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState<string>('all');
    const [cart, setCart] = useState<Record<string, number>>({});
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        productsApi.getAll()
            .then((r) => setProducts(r.data))
            .catch(() => {})
            .finally(() => setProductsLoading(false));
    }, []);

    // Filter products by search query and active category
    const filteredProducts = useMemo(() => {
        let results = products;
        if (activeCategory !== 'all') {
            results = results.filter((p) => p.category === activeCategory);
        }
        if (search.trim()) {
            const q = search.toLowerCase();
            results = results.filter(
                (p) =>
                    p.name.toLowerCase().includes(q) ||
                    p.sku?.toLowerCase().includes(q)
            );
        }
        return results;
    }, [search, activeCategory, products]);

    const addToCart = (id: string) => {
        setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
    };
    const removeFromCart = (id: string) => {
        setCart((c) => {
            const next = { ...c };
            if (next[id] > 1) next[id]--;
            else delete next[id];
            return next;
        });
    };

    const totalItems = useMemo(() => Object.values(cart).reduce((a, b) => a + b, 0), [cart]);
    const totalPrice = useMemo(
        () =>
            Object.entries(cart).reduce((total, [id, qty]) => {
                const product = products.find((p) => p.id === id);
                return total + (product ? product.price * qty : 0);
            }, 0),
        [cart, products]
    );

    const handlePlaceOrder = async () => {
        if (submitting) return;
        setSubmitting(true);

        const orderedItems = Object.entries(cart).map(([id, qty]) => {
            const product = products.find((p) => p.id === id)!;
            return {
                id: product.id,
                name: product.name,
                brand: '',
                price: product.price,
                unit: '',
                icon: '📦',
                qty,
            };
        });
        setOrderItems(orderedItems);

        const apiItems = orderedItems.map((i) => {
            const product = products.find((p) => p.id === i.id)!;
            return {
                productId: i.id,
                productName: product.name,
                sku: product.sku,
                price: product.price,
                quantity: i.qty,
            };
        });

        try {
            await ordersApi.create({ salonId, items: apiItems });
            show('success', `${totalItems} item${totalItems > 1 ? 's' : ''} worth ₹${totalPrice.toLocaleString()} added to this visit.`);
            clearOrder();
            navigation.goBack();
        } catch (error: any) {
            if (!error.response) {
                // Network error — queue for offline sync
                useSyncStore.getState().addToQueue('order', { salonId, items: apiItems });
                show('info', 'Order saved offline. Will sync when connected.');
                clearOrder();
                navigation.goBack();
            } else {
                const message = error.response?.data?.error ?? error.message ?? 'Failed to place order. Please try again.';
                show('error', message);
            }
        } finally {
            setSubmitting(false);
        }
    };

    const renderProduct = ({ item }: { item: Product }) => {
        const qty = cart[item.id] || 0;
        return (
            <View style={styles.productCard}>
                <View style={styles.productIcon}>
                    <Text style={styles.productEmoji}>📦</Text>
                </View>
                <View style={styles.productBody}>
                    {/* Top row: name + sku */}
                    <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
                    <Text style={styles.productBrand}>{item.sku} · {item.category}</Text>
                    {/* Bottom row: price + controls */}
                    <View style={styles.productBottomRow}>
                        <Text style={styles.productPrice}>₹{item.price}</Text>
                        <View style={styles.qtyControls}>
                            {qty > 0 ? (
                                <View style={styles.qtyRow}>
                                    <TouchableOpacity style={styles.qtyButton} onPress={() => removeFromCart(item.id)}>
                                        <Ionicons name="remove" size={16} color={Colors.primary} />
                                    </TouchableOpacity>
                                    <Text style={styles.qtyText}>{qty}</Text>
                                    <TouchableOpacity style={styles.qtyButton} onPress={() => addToCart(item.id)}>
                                        <Ionicons name="add" size={16} color={Colors.primary} />
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <TouchableOpacity style={styles.addButton} onPress={() => addToCart(item.id)}>
                                    <Ionicons name="add" size={16} color={Colors.primary} />
                                    <Text style={styles.addText}>Add</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            <Header title="Place Order" subtitle={salonName} onBack={() => navigation.goBack()} />

            {/* Search bar */}
            <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={18} color={Colors.gray400} />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search products..."
                    placeholderTextColor={Colors.gray400}
                    value={search}
                    onChangeText={setSearch}
                    autoCorrect={false}
                />
                {search.length > 0 && (
                    <TouchableOpacity onPress={() => setSearch('')}>
                        <Ionicons name="close-circle" size={18} color={Colors.gray400} />
                    </TouchableOpacity>
                )}
            </View>

            {/* Category tabs */}
            <View style={styles.categoryTabsRow}>
                <TouchableOpacity
                    style={[styles.categoryTab, activeCategory === 'all' && styles.categoryTabActive]}
                    onPress={() => setActiveCategory('all')}
                >
                    <Text style={[styles.categoryTabText, activeCategory === 'all' && styles.categoryTabTextActive]}>
                        All
                    </Text>
                </TouchableOpacity>
                {productCategories.map((cat) => (
                    <TouchableOpacity
                        key={cat}
                        style={[styles.categoryTab, activeCategory === cat && styles.categoryTabActive]}
                        onPress={() => setActiveCategory(cat)}
                    >
                        <Text style={[styles.categoryTabText, activeCategory === cat && styles.categoryTabTextActive]}>
                            {cat.charAt(0).toUpperCase() + cat.slice(1)}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {productsLoading ? (
                <View style={styles.emptyState}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={filteredProducts}
                    keyExtractor={(item) => item.id}
                    renderItem={renderProduct}
                    contentContainerStyle={[styles.listContent, { paddingBottom: totalItems > 0 ? 120 : Spacing['3xl'] }]}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Ionicons name="search" size={40} color={Colors.gray300} />
                            <Text style={styles.emptyTitle}>No products found</Text>
                            <Text style={styles.emptySubtitle}>Try a different search term</Text>
                        </View>
                    }
                />
            )}

            {/* Cart summary */}
            {totalItems > 0 && (
                <View style={[styles.cartBar, { paddingBottom: insets.bottom + Spacing.md }]}>
                    <View style={styles.cartLeft}>
                        <Ionicons name="cart" size={20} color={Colors.primary} />
                        <View>
                            <Text style={styles.cartTotal}>₹{totalPrice.toLocaleString()}</Text>
                            <Text style={styles.cartItems}>{totalItems} item{totalItems > 1 ? 's' : ''}</Text>
                        </View>
                    </View>
                    <TouchableOpacity
                        style={[styles.orderButton, submitting && styles.orderButtonDisabled]}
                        onPress={handlePlaceOrder}
                        activeOpacity={0.8}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <ActivityIndicator size="small" color={Colors.white} />
                        ) : (
                            <>
                                <Text style={styles.orderButtonText}>Place Order</Text>
                                <Ionicons name="arrow-forward" size={16} color={Colors.white} />
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.backgroundSecondary },

    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.white,
        marginHorizontal: Spacing.lg,
        marginBottom: Spacing.md,
        borderRadius: BorderRadius.lg,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        gap: Spacing.sm,
        ...Shadows.sm,
    },
    searchInput: {
        flex: 1,
        ...Typography.body,
        color: Colors.textPrimary,
        paddingVertical: 4,
    },

    categoryTabsRow: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.lg,
        gap: Spacing.sm,
        marginBottom: Spacing.md,
        flexWrap: 'wrap',
    },
    categoryTab: {
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.xs + 2,
        borderRadius: BorderRadius.full,
        backgroundColor: Colors.white,
        borderWidth: 1,
        borderColor: Colors.border,
    },
    categoryTabActive: {
        backgroundColor: Colors.primarySoft,
        borderColor: Colors.primary,
    },
    categoryTabText: { ...Typography.caption, color: Colors.textSecondary, textTransform: 'capitalize' },
    categoryTabTextActive: { color: Colors.primary, fontWeight: '600' },

    listContent: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },

    productCard: {
        flexDirection: 'row',
        backgroundColor: Colors.white,
        borderRadius: BorderRadius.lg,
        padding: Spacing.md,
        marginBottom: Spacing.sm,
        gap: Spacing.md,
        ...Shadows.sm,
    },
    productIcon: {
        width: 44,
        height: 44,
        borderRadius: BorderRadius.md,
        backgroundColor: Colors.gray100,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 2,
    },
    productEmoji: { fontSize: 22 },
    productBody: { flex: 1 },
    productName: { ...Typography.label, color: Colors.textPrimary, fontSize: 14 },
    productBrand: { ...Typography.caption, color: Colors.textTertiary, marginTop: 2 },
    productBottomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: Spacing.sm,
    },
    productPrice: { ...Typography.label, color: Colors.primary, fontSize: 15 },

    qtyControls: { flexShrink: 0 },
    qtyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        backgroundColor: Colors.primarySoft,
        borderRadius: BorderRadius.full,
        paddingHorizontal: 4,
        paddingVertical: 4,
    },
    qtyButton: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
    },
    qtyText: { ...Typography.label, color: Colors.primary, minWidth: 20, textAlign: 'center' },

    addButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        borderWidth: 1,
        borderColor: Colors.primary,
        borderRadius: BorderRadius.full,
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
    },
    addText: { ...Typography.labelSmall, color: Colors.primary },

    emptyState: {
        alignItems: 'center',
        paddingTop: Spacing['4xl'],
        gap: Spacing.md,
    },
    emptyTitle: { ...Typography.h4, color: Colors.textSecondary },
    emptySubtitle: { ...Typography.body, color: Colors.textTertiary },

    cartBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.white,
        paddingHorizontal: Spacing.lg,
        paddingTop: Spacing.md,
        borderTopWidth: 1,
        borderTopColor: Colors.border,
        ...Shadows.lg,
    },
    cartLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.sm,
        flexShrink: 1,
    },
    cartTotal: { ...Typography.h4, color: Colors.textPrimary, fontSize: 16 },
    cartItems: { ...Typography.caption, color: Colors.textTertiary },
    orderButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.xs,
        backgroundColor: Colors.primary,
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
        borderRadius: BorderRadius.full,
        minWidth: 120,
        justifyContent: 'center',
    },
    orderButtonDisabled: {
        opacity: 0.6,
    },
    orderButtonText: {
        ...Typography.label,
        color: Colors.white,
        fontSize: 14,
    },
});
