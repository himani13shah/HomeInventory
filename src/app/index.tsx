import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const STORAGE_KEY = '@ghar_inventory_items_v3';

type Category =
  | 'Groceries'
  | 'Kitchen'
  | 'Electronics'
  | 'Clothing'
  | 'Home & Decor'
  | 'Personal Care'
  | 'Other';

interface InventoryItem {
  id: number;
  created_at: string;
  name: string;
  quantity: number | null;
  amount: number | null;
  photo: string | null;
  brand: string | null;
  seller: string | null;
  unit: string | null;
  expiry_date: string | null;
  category: Category;
  wishlist: boolean;
  purchased_date: string;
  notes: string | null;
}

type ScreenView =
  | 'home'
  | 'inventory'
  | 'recent'
  | 'categoryDetail'
  | 'storeDetail';

type PeriodFilter = 'month' | '3months' | 'year';

const CATEGORIES: Category[] = [
  'Groceries',
  'Kitchen',
  'Electronics',
  'Clothing',
  'Home & Decor',
  'Personal Care',
  'Other',
];

const CATEGORY_COLORS: Record<Category, string> = {
  Groceries: '#10B981',
  Kitchen: '#F59E0B',
  Electronics: '#3B82F6',
  Clothing: '#EC4899',
  'Home & Decor': '#8B5CF6',
  'Personal Care': '#14B8A6',
  Other: '#6B7280',
};

const getTodayString = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const SAMPLE_ITEMS: InventoryItem[] = [
  {
    id: 1,
    created_at: new Date().toISOString(),
    name: 'Basmati Rice',
    quantity: 5,
    amount: 12.5,
    photo: null,
    brand: 'Tilda',
    seller: 'Tesco',
    unit: 'kg',
    expiry_date: '2027-06-15',
    category: 'Groceries',
    wishlist: false,
    purchased_date: getTodayString(),
    notes: 'Extra long grain for biryani',
  },
  {
    id: 2,
    created_at: new Date().toISOString(),
    name: 'Cast Iron Skillet',
    quantity: 1,
    amount: 34.0,
    photo: null,
    brand: 'Lodge',
    seller: 'Amazon',
    unit: 'pc',
    expiry_date: null,
    category: 'Kitchen',
    wishlist: false,
    purchased_date: getTodayString(),
    notes: 'Pre-seasoned 10-inch pan',
  },
  {
    id: 3,
    created_at: new Date().toISOString(),
    name: 'Noise Cancelling Headphones',
    quantity: 1,
    amount: 149.99,
    photo: null,
    brand: 'Sony',
    seller: 'Currys',
    unit: 'pc',
    expiry_date: null,
    category: 'Electronics',
    wishlist: true,
    purchased_date: getTodayString(),
    notes: 'Wait for Black Friday sale',
  },
  {
    id: 4,
    created_at: new Date().toISOString(),
    name: 'Air Fryer Liner Pack',
    quantity: 100,
    amount: 9.99,
    photo: null,
    brand: 'Ninja',
    seller: 'Amazon',
    unit: 'pcs',
    expiry_date: null,
    category: 'Kitchen',
    wishlist: true,
    purchased_date: getTodayString(),
    notes: 'Square parchment liners',
  },
];

function polarToCartesian(cx: number, cy: number, r: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(angleInRadians),
    y: cy + r * Math.sin(angleInRadians),
  };
}

function createPieSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x,
    start.y,
    'A',
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    'Z',
  ].join(' ');
}

export default function App() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [activeScreen, setActiveScreen] = useState<ScreenView>('home');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'owned' | 'wishlist'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Period & Drill-down states
  const [spendingPeriod, setSpendingPeriod] = useState<PeriodFilter>('month');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [selectedSeller, setSelectedSeller] = useState<string | null>(null);

  // Side Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerAnim = useRef(new Animated.Value(-SCREEN_WIDTH * 0.78)).current;

  // Add / Edit Form Modal State (All Supabase Inventory columns)
  const [formModalVisible, setFormModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('Groceries');
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('');
  const [amount, setAmount] = useState('');
  const [brand, setBrand] = useState('');
  const [seller, setSeller] = useState('');
  const [wishlist, setWishlist] = useState(false);
  const [purchasedDate, setPurchasedDate] = useState(getTodayString());
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);

  // Mom AI Modal & Draggable Bubble State
  const [momModalVisible, setMomModalVisible] = useState(false);
  const [momInput, setMomInput] = useState('');
  const [momMessages, setMomMessages] = useState<{ sender: 'mom' | 'user'; text: string }[]>([
    {
      sender: 'mom',
      text: 'Namaste beta! Tell me what you bought or want to buy, or upload a receipt photo, and I will organize your home inventory!',
    },
  ]);

  const pan = useRef(
    new Animated.ValueXY({ x: SCREEN_WIDTH - 76, y: SCREEN_HEIGHT - 160 })
  ).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        pan.setOffset({
          x: (pan.x as any)._value,
          y: (pan.y as any)._value,
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_, gesture) => {
        pan.flattenOffset();
        if (Math.abs(gesture.dx) < 5 && Math.abs(gesture.dy) < 5) {
          setMomModalVisible(true);
        }
      },
    })
  ).current;

  // Load items from AsyncStorage
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          setItems(JSON.parse(stored));
        } else {
          setItems(SAMPLE_ITEMS);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_ITEMS));
        }
      } catch (e) {
        setItems(SAMPLE_ITEMS);
      }
    })();
  }, []);

  const saveItems = async (updated: InventoryItem[]) => {
    setItems(updated);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save items', e);
    }
  };

  // Drawer Controls
  const openDrawer = () => {
    setDrawerOpen(true);
    Animated.timing(drawerAnim, {
      toValue: 0,
      duration: 240,
      useNativeDriver: true,
    }).start();
  };

  const closeDrawer = () => {
    Animated.timing(drawerAnim, {
      toValue: -SCREEN_WIDTH * 0.78,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setDrawerOpen(false));
  };

  // Form Modal Controls
  const openAddForm = () => {
    setEditingItem(null);
    setName('');
    setCategory('Groceries');
    setCategoryDropdownOpen(false);
    setQuantity('1');
    setUnit('');
    setAmount('');
    setBrand('');
    setSeller('');
    setWishlist(false);
    setPurchasedDate(getTodayString());
    setExpiryDate('');
    setNotes('');
    setPhoto(null);
    setFormModalVisible(true);
  };

  const openEditForm = (item: InventoryItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setCategoryDropdownOpen(false);
    setQuantity(item.quantity !== null ? String(item.quantity) : '');
    setUnit(item.unit || '');
    setAmount(item.amount !== null ? String(item.amount) : '');
    setBrand(item.brand || '');
    setSeller(item.seller || '');
    setWishlist(item.wishlist);
    setPurchasedDate(item.purchased_date || getTodayString());
    setExpiryDate(item.expiry_date || '');
    setNotes(item.notes || '');
    setPhoto(item.photo);
    setFormModalVisible(true);
  };

  const pickImage = async (useCamera: boolean) => {
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission needed', 'Camera permission is required to take a photo.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.7,
        });
        if (!res.canceled && res.assets[0]) {
          setPhoto(res.assets[0].uri);
        }
      } else {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.7,
        });
        if (!res.canceled && res.assets[0]) {
          setPhoto(res.assets[0].uri);
        }
      }
    } catch (err) {
      Alert.alert('Error', 'Could not select image.');
    }
  };

  const handleSaveItem = () => {
    if (!name.trim()) {
      Alert.alert('Missing Name', 'Please enter an item name.');
      return;
    }

    const parsedQuantity = quantity.trim() !== '' ? parseFloat(quantity) : null;
    const parsedAmount = amount.trim() !== '' ? parseFloat(amount) : null;
    const resolvedPurchasedDate = purchasedDate.trim() || getTodayString();

    const itemPayload: InventoryItem = {
      id: editingItem ? editingItem.id : Date.now(),
      created_at: editingItem ? editingItem.created_at : new Date().toISOString(),
      name: name.trim(),
      quantity: parsedQuantity !== null && !isNaN(parsedQuantity) ? parsedQuantity : null,
      amount: parsedAmount !== null && !isNaN(parsedAmount) ? parsedAmount : null,
      photo: photo || null,
      brand: brand.trim() || null,
      seller: seller.trim() || null,
      unit: unit.trim() || null,
      expiry_date: wishlist ? null : expiryDate.trim() || null,
      category,
      wishlist,
      purchased_date: resolvedPurchasedDate,
      notes: notes.trim() || null,
    };

    if (editingItem) {
      const updated = items.map((it) => (it.id === editingItem.id ? itemPayload : it));
      saveItems(updated);
    } else {
      saveItems([itemPayload, ...items]);
    }
    setFormModalVisible(false);
  };

  const handleDeleteItem = (id: number) => {
    Alert.alert('Delete Item', 'Are you sure you want to remove this item?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => saveItems(items.filter((it) => it.id !== id)),
      },
    ]);
  };

  // Filtered Owned Items for Spending Chart by Period
  const periodOwnedItems = useMemo(() => {
    const now = new Date();
    return items.filter((item) => {
      if (item.wishlist) return false;
      const dateStr = item.purchased_date || item.created_at;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return true;

      if (spendingPeriod === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      if (spendingPeriod === '3months') {
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(now.getMonth() - 3);
        return d >= threeMonthsAgo;
      }
      if (spendingPeriod === 'year') {
        return d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [items, spendingPeriod]);

  const categorySpending = useMemo(() => {
    const totals: Record<Category, number> = {
      Groceries: 0,
      Kitchen: 0,
      Electronics: 0,
      Clothing: 0,
      'Home & Decor': 0,
      'Personal Care': 0,
      Other: 0,
    };
    periodOwnedItems.forEach((it) => {
      totals[it.category] = (totals[it.category] || 0) + (it.amount || 0);
    });
    return CATEGORIES.map((cat) => ({
      category: cat,
      amount: totals[cat],
      color: CATEGORY_COLORS[cat],
    })).filter((entry) => entry.amount > 0);
  }, [periodOwnedItems]);

  const totalSpent = useMemo(
    () => categorySpending.reduce((sum, c) => sum + c.amount, 0),
    [categorySpending]
  );

  // Wishlist grouped by seller
  const wishlistBySeller = useMemo(() => {
    const map: Record<string, { seller: string; count: number; totalCost: number }> = {};
    items
      .filter((it) => it.wishlist)
      .forEach((it) => {
        const st = (it.seller && it.seller.trim()) || 'Unspecified';
        if (!map[st]) {
          map[st] = { seller: st, count: 0, totalCost: 0 };
        }
        map[st].count += 1;
        map[st].totalCost += it.amount || 0;
      });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [items]);

  const maxSellerCount = useMemo(
    () => Math.max(...wishlistBySeller.map((s) => s.count), 1),
    [wishlistBySeller]
  );

  // Filtered Inventory List
  const displayedInventory = useMemo(() => {
    return items.filter((it) => {
      if (inventoryFilter === 'owned' && it.wishlist) return false;
      if (inventoryFilter === 'wishlist' && !it.wishlist) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          it.name.toLowerCase().includes(q) ||
          (it.seller && it.seller.toLowerCase().includes(q)) ||
          (it.brand && it.brand.toLowerCase().includes(q)) ||
          it.category.toLowerCase().includes(q) ||
          (it.notes && it.notes.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [items, inventoryFilter, searchQuery]);

  // Render Item Card
  const renderItemCard = ({ item }: { item: InventoryItem }) => (
    <View style={styles.itemCard}>
      {item.photo ? (
        <Image source={{ uri: item.photo }} style={styles.itemThumb} />
      ) : (
        <View
          style={[
            styles.itemThumbPlaceholder,
            { backgroundColor: CATEGORY_COLORS[item.category] + '22' },
          ]}
        >
          <Text style={[styles.itemThumbInitial, { color: CATEGORY_COLORS[item.category] }]}>
            {item.name.charAt(0).toUpperCase()}
          </Text>
        </View>
      )}

      <View style={styles.itemDetails}>
        <View style={styles.itemTitleRow}>
          <Text style={styles.itemName} numberOfLines={1}>
            {item.name}
          </Text>
          {item.wishlist && <Text style={styles.wishlistBadge}>♥ Wishlist</Text>}
        </View>

        <Text style={styles.itemMeta}>
          {item.category}
          {item.brand ? ` • ${item.brand}` : ''}
          {item.seller ? ` • ${item.seller}` : ''}
          {item.quantity !== null ? ` • Qty: ${item.quantity}${item.unit ? ' ' + item.unit : ''}` : ''}
        </Text>

        {!item.wishlist && (item.purchased_date || item.expiry_date) && (
          <Text style={styles.itemDatesText}>
            {item.purchased_date ? `Bought: ${item.purchased_date}` : ''}
            {item.purchased_date && item.expiry_date ? '  |  ' : ''}
            {item.expiry_date ? `Exp: ${item.expiry_date}` : ''}
          </Text>
        )}

        {item.notes ? (
          <Text style={styles.itemNotesText} numberOfLines={2}>
            📝 {item.notes}
          </Text>
        ) : null}

        {item.amount !== null && (
          <Text style={styles.itemPrice}>£{item.amount.toFixed(2)}</Text>
        )}
      </View>

      <View style={styles.itemActions}>
        <TouchableOpacity onPress={() => openEditForm(item)} style={styles.actionBtn}>
          <Text style={styles.editIcon}>✎</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => handleDeleteItem(item.id)} style={styles.actionBtn}>
          <Text style={styles.deleteIcon}>🗑</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Render Pie Chart
  const renderPieChart = () => {
    const size = 210;
    const radius = 90;
    const cx = size / 2;
    const cy = size / 2;

    if (categorySpending.length === 0) {
      return (
        <View style={styles.emptyChartBox}>
          <Text style={styles.emptyChartText}>No owned expenses logged for this period.</Text>
        </View>
      );
    }

    let currentAngle = 0;

    return (
      <View style={styles.pieWrapper}>
        <Svg width={size} height={size}>
          <G>
            {categorySpending.map((slice) => {
              const sliceAngle = (slice.amount / totalSpent) * 360;
              if (sliceAngle >= 359.9) {
                return (
                  <Circle
                    key={slice.category}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={slice.color}
                    onPress={() => {
                      setSelectedCategory(slice.category);
                      setActiveScreen('categoryDetail');
                    }}
                  />
                );
              }
              const path = createPieSlicePath(
                cx,
                cy,
                radius,
                currentAngle,
                currentAngle + sliceAngle
              );
              currentAngle += sliceAngle;
              return (
                <Path
                  key={slice.category}
                  d={path}
                  fill={slice.color}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  onPress={() => {
                    setSelectedCategory(slice.category);
                    setActiveScreen('categoryDetail');
                  }}
                />
              );
            })}
            <Circle cx={cx} cy={cy} r={46} fill="#FFFFFF" />
            <SvgText
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              fontSize="11"
              fill="#6B7280"
              fontWeight="600"
            >
              Total
            </SvgText>
            <SvgText
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              fontSize="14"
              fill="#111827"
              fontWeight="bold"
            >
              £{totalSpent.toFixed(0)}
            </SvgText>
          </G>
        </Svg>

        {/* Clickable Legend */}
        <View style={styles.legendContainer}>
          {categorySpending.map((slice) => (
            <TouchableOpacity
              key={slice.category}
              style={styles.legendChip}
              onPress={() => {
                setSelectedCategory(slice.category);
                setActiveScreen('categoryDetail');
              }}
            >
              <View style={[styles.legendDot, { backgroundColor: slice.color }]} />
              <Text style={styles.legendLabel}>
                {slice.category}: £{slice.amount.toFixed(2)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />

      {/* Top Navigation Bar */}
      <View style={styles.header}>
        <TouchableOpacity onPress={openDrawer} style={styles.menuBtn}>
          <Text style={styles.menuIcon}>☰</Text>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          {activeScreen === 'home' && 'Ghar Inventory'}
          {activeScreen === 'inventory' && 'Inventory List'}
          {activeScreen === 'recent' && 'Recent Entries'}
          {activeScreen === 'categoryDetail' && `${selectedCategory} Expenses`}
          {activeScreen === 'storeDetail' && `${selectedSeller} Wishlist`}
        </Text>

        {activeScreen !== 'home' ? (
          <TouchableOpacity onPress={() => setActiveScreen('home')} style={styles.homePill}>
            <Text style={styles.homePillText}>Home</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={openAddForm} style={styles.addBtn}>
            <Text style={styles.addBtnText}>+</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* SCREEN 1: HOME DASHBOARD */}
      {activeScreen === 'home' && (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Spending Pie Chart Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Spending Breakdown</Text>
            <Text style={styles.cardSubtitle}>Tap any slice or category to view expenses</Text>

            {renderPieChart()}

            {/* Period Switcher Buttons */}
            <View style={styles.periodRow}>
              {(
                [
                  { key: 'month', label: 'This Month' },
                  { key: '3months', label: 'Last 3 Months' },
                  { key: 'year', label: 'This Year' },
                ] as { key: PeriodFilter; label: string }[]
              ).map((tab) => (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.periodBtn,
                    spendingPeriod === tab.key && styles.periodBtnActive,
                  ]}
                  onPress={() => setSpendingPeriod(tab.key)}
                >
                  <Text
                    style={[
                      styles.periodBtnText,
                      spendingPeriod === tab.key && styles.periodBtnTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Wishlist by Seller Bar Chart Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Wishlist by Seller</Text>
            <Text style={styles.cardSubtitle}>Tap a seller bar to see its wishlisted items</Text>

            {wishlistBySeller.length === 0 ? (
              <Text style={styles.emptyChartText}>No wishlisted items yet.</Text>
            ) : (
              <View style={styles.barChartContainer}>
                {wishlistBySeller.map((entry) => {
                  const widthPct = Math.max((entry.count / maxSellerCount) * 100, 15);
                  return (
                    <TouchableOpacity
                      key={entry.seller}
                      style={styles.barRow}
                      onPress={() => {
                        setSelectedSeller(entry.seller);
                        setActiveScreen('storeDetail');
                      }}
                    >
                      <View style={styles.barLabelRow}>
                        <Text style={styles.barStoreName}>{entry.seller}</Text>
                        <Text style={styles.barStoreCount}>
                          {entry.count} {entry.count === 1 ? 'item' : 'items'} (£
                          {entry.totalCost.toFixed(2)})
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { width: `${widthPct}%` }]} />
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}

      {/* SCREEN 2: FULL INVENTORY LIST */}
      {activeScreen === 'inventory' && (
        <View style={styles.flexOne}>
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search items, brands, sellers, notes..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <View style={styles.filterTabs}>
              {(['all', 'owned', 'wishlist'] as const).map((tab) => (
                <TouchableOpacity
                  key={tab}
                  style={[styles.filterTab, inventoryFilter === tab && styles.filterTabActive]}
                  onPress={() => setInventoryFilter(tab)}
                >
                  <Text
                    style={[
                      styles.filterTabText,
                      inventoryFilter === tab && styles.filterTabTextActive,
                    ]}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <FlatList
            data={displayedInventory}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItemCard}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={styles.emptyListText}>No matching items found.</Text>
            }
          />
        </View>
      )}

      {/* SCREEN 3: RECENT ENTRIES */}
      {activeScreen === 'recent' && (
        <FlatList
          data={items.slice(0, 15)}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItemCard}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.emptyListText}>No recent entries yet.</Text>}
        />
      )}

      {/* SCREEN 4: CATEGORY EXPENSE DRILL-DOWN */}
      {activeScreen === 'categoryDetail' && selectedCategory && (
        <FlatList
          data={periodOwnedItems.filter((it) => it.category === selectedCategory)}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItemCard}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.detailBanner}>
              <Text style={styles.detailBannerText}>
                Showing {selectedCategory} purchases ({spendingPeriod})
              </Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.emptyListText}>No items found in this category.</Text>
          }
        />
      )}

      {/* SCREEN 5: SELLER WISHLIST DRILL-DOWN */}
      {activeScreen === 'storeDetail' && selectedSeller && (
        <FlatList
          data={items.filter(
            (it) =>
              it.wishlist && ((it.seller && it.seller.trim()) || 'Unspecified') === selectedSeller
          )}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItemCard}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.detailBanner}>
              <Text style={styles.detailBannerText}>
                Wishlisted items from {selectedSeller}
              </Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.emptyListText}>No wishlisted items for this seller.</Text>
          }
        />
      )}

      {/* SIDE NAVIGATION DRAWER */}
      <Modal visible={drawerOpen} transparent animationType="none" onRequestClose={closeDrawer}>
        <View style={styles.drawerOverlay}>
          <Animated.View
            style={[styles.drawerContainer, { transform: [{ translateX: drawerAnim }] }]}
          >
            <Text style={styles.drawerTitle}>Ghar Menu</Text>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                setActiveScreen('home');
                closeDrawer();
              }}
            >
              <Text style={styles.drawerItemText}>📊 Dashboard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                setInventoryFilter('all');
                setActiveScreen('inventory');
                closeDrawer();
              }}
            >
              <Text style={styles.drawerItemText}>📦 All Inventory</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                setInventoryFilter('owned');
                setActiveScreen('inventory');
                closeDrawer();
              }}
            >
              <Text style={styles.drawerItemText}>✅ Owned Items</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                setInventoryFilter('wishlist');
                setActiveScreen('inventory');
                closeDrawer();
              }}
            >
              <Text style={styles.drawerItemText}>♥ Wishlist Items</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                setActiveScreen('recent');
                closeDrawer();
              }}
            >
              <Text style={styles.drawerItemText}>🕒 Recent Entries</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                closeDrawer();
                openAddForm();
              }}
            >
              <Text style={styles.drawerItemText}>➕ Add New Item</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => {
                closeDrawer();
                setMomModalVisible(true);
              }}
            >
              <Text style={styles.drawerItemText}>🧕 Ask Mom AI</Text>
            </TouchableOpacity>
          </Animated.View>
          <TouchableOpacity style={styles.drawerBackdrop} onPress={closeDrawer} />
        </View>
      </Modal>

      {/* KEYBOARD-SAFE ADD / EDIT ITEM MODAL (ALL INVENTORY TABLE COLUMNS) */}
      <Modal
        visible={formModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setFormModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        >
          <View style={styles.formSheet}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>
                {editingItem ? 'Edit Object' : 'Add New Object'}
              </Text>
              <TouchableOpacity onPress={() => setFormModalVisible(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={styles.formScrollContent}
            >
              {/* 1. Photo (photo) */}
              <Text style={styles.label}>Photo</Text>
              <View style={styles.photoRow}>
                {photo ? (
                  <Image source={{ uri: photo }} style={styles.previewImage} />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={styles.photoPlaceholderText}>No Photo</Text>
                  </View>
                )}
                <View style={styles.photoButtons}>
                  <TouchableOpacity
                    style={styles.photoActionBtn}
                    onPress={() => pickImage(true)}
                  >
                    <Text style={styles.photoActionText}>📷 Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.photoActionBtn}
                    onPress={() => pickImage(false)}
                  >
                    <Text style={styles.photoActionText}>🖼 Gallery</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 2. Name (name - required) */}
              <Text style={styles.label}>Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Basmati Rice, Air Fryer"
                value={name}
                onChangeText={setName}
              />

              {/* 3. Category (category - required FK) */}
              <Text style={styles.label}>Category *</Text>
              <TouchableOpacity
                style={styles.dropdownBtn}
                onPress={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
              >
                <Text style={styles.dropdownBtnText}>{category}</Text>
                <Text style={styles.dropdownArrow}>{categoryDropdownOpen ? '▲' : '▼'}</Text>
              </TouchableOpacity>
              {categoryDropdownOpen && (
                <View style={styles.dropdownMenu}>
                  {CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={styles.dropdownOption}
                      onPress={() => {
                        setCategory(cat);
                        setCategoryDropdownOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.dropdownOptionText,
                          category === cat && styles.dropdownOptionSelected,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* 4. Quantity (quantity) & 5. Unit (unit) */}
              <View style={styles.rowInputs}>
                <View style={styles.halfInput}>
                  <Text style={styles.label}>Quantity</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., 1, 2.5"
                    keyboardType="decimal-pad"
                    value={quantity}
                    onChangeText={setQuantity}
                  />
                </View>
                <View style={styles.halfInput}>
                  <Text style={styles.label}>Unit</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., kg, pcs, L"
                    value={unit}
                    onChangeText={setUnit}
                  />
                </View>
              </View>

              {/* 6. Amount (amount) */}
              <Text style={styles.label}>Amount (£)</Text>
              <TextInput
                style={styles.input}
                placeholder="0.00"
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
              />

              {/* 7. Brand (brand) & 8. Seller (seller) */}
              <View style={styles.rowInputs}>
                <View style={styles.halfInput}>
                  <Text style={styles.label}>Brand</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., Tilda, Sony"
                    value={brand}
                    onChangeText={setBrand}
                  />
                </View>
                <View style={styles.halfInput}>
                  <Text style={styles.label}>Seller</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., Tesco, Amazon"
                    value={seller}
                    onChangeText={setSeller}
                  />
                </View>
              </View>

              {/* 9. Wishlist (wishlist) */}
              <TouchableOpacity
                style={[styles.wishlistToggle, wishlist && styles.wishlistToggleActive]}
                onPress={() => setWishlist(!wishlist)}
              >
                <Text style={[styles.heartIcon, wishlist && styles.heartIconActive]}>
                  {wishlist ? '♥' : '♡'}
                </Text>
                <Text
                  style={[
                    styles.wishlistToggleText,
                    wishlist && styles.wishlistToggleTextActive,
                  ]}
                >
                  {wishlist ? 'Added to Wishlist' : 'Add to Wishlist'}
                </Text>
              </TouchableOpacity>

              {/* 10. Purchased Date (purchased_date) & 11. Expiry Date (expiry_date) - Hidden when wishlist is true */}
              {!wishlist && (
                <View style={styles.rowInputs}>
                  <View style={styles.halfInput}>
                    <Text style={styles.label}>Purchased Date *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD"
                      value={purchasedDate}
                      onChangeText={setPurchasedDate}
                    />
                  </View>
                  <View style={styles.halfInput}>
                    <Text style={styles.label}>Expiry Date</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD (optional)"
                      value={expiryDate}
                      onChangeText={setExpiryDate}
                    />
                  </View>
                </View>
              )}

              {/* 12. Notes (notes) */}
              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, styles.notesInput]}
                placeholder="Add any extra details, warranty info, or reminders..."
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />

              {/* Save Button */}
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveItem}>
                <Text style={styles.saveBtnText}>
                  {editingItem ? 'Update Item' : 'Save Item'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* DRAGGABLE FLOATING MOM AI BUTTON */}
      <Animated.View
        style={[styles.momBubble, { transform: [{ translateX: pan.x }, { translateY: pan.y }] }]}
        {...panResponder.panHandlers}
      >
        <Text style={styles.momBubbleEmoji}>🧕</Text>
        <Text style={styles.momBubbleText}>Mom AI</Text>
      </Animated.View>

      {/* MOM AI CHAT MODAL */}
      <Modal
        visible={momModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setMomModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.momSheet}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>🧕 Indian Mom AI</Text>
              <TouchableOpacity onPress={() => setMomModalVisible(false)}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.chatArea}>
              {momMessages.map((msg, index) => (
                <View
                  key={index}
                  style={[
                    styles.chatBubble,
                    msg.sender === 'user' ? styles.userBubble : styles.momReplyBubble,
                  ]}
                >
                  <Text
                    style={
                      msg.sender === 'user' ? styles.userBubbleText : styles.momReplyText
                    }
                  >
                    {msg.text}
                  </Text>
                </View>
              ))}
            </ScrollView>

            <View style={styles.chatInputRow}>
              <TextInput
                style={styles.chatInput}
                placeholder="Ask Mom AI about groceries or budget..."
                value={momInput}
                onChangeText={setMomInput}
              />
              <TouchableOpacity
                style={styles.sendBtn}
                onPress={() => {
                  if (!momInput.trim()) return;
                  const userText = momInput.trim();
                  setMomMessages((prev) => [
                    ...prev,
                    { sender: 'user', text: userText },
                    {
                      sender: 'mom',
                      text: `Accha beta, I noted "${userText}". Tap '+' anytime to save it with photo, brand, seller, and expiry date!`,
                    },
                  ]);
                  setMomInput('');
                }}
              >
                <Text style={styles.sendBtnText}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  menuBtn: {
    padding: 6,
  },
  menuIcon: {
    fontSize: 22,
    color: '#111827',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  addBtn: {
    backgroundColor: '#10B981',
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 24,
  },
  homePill: {
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  homePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
    marginBottom: 12,
  },
  pieWrapper: {
    alignItems: 'center',
  },
  emptyChartBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyChartText: {
    color: '#6B7280',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 16,
  },
  legendContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 12,
    gap: 8,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 6,
  },
  legendLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  periodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 8,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  periodBtnActive: {
    backgroundColor: '#111827',
  },
  periodBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  periodBtnTextActive: {
    color: '#FFFFFF',
  },
  barChartContainer: {
    gap: 12,
  },
  barRow: {
    gap: 4,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barStoreName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  barStoreCount: {
    fontSize: 12,
    color: '#6B7280',
  },
  barTrack: {
    height: 14,
    backgroundColor: '#F3F4F6',
    borderRadius: 7,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: '#EC4899',
    borderRadius: 7,
  },
  searchContainer: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  searchInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    marginBottom: 10,
  },
  filterTabs: {
    flexDirection: 'row',
    gap: 8,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: '#10B981',
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  filterTabTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    padding: 16,
    paddingBottom: 100,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  itemThumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    marginRight: 12,
  },
  itemThumbPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 10,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemThumbInitial: {
    fontSize: 20,
    fontWeight: '700',
  },
  itemDetails: {
    flex: 1,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    flexShrink: 1,
  },
  wishlistBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EC4899',
    backgroundColor: '#FCE7F3',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  itemMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  itemDatesText: {
    fontSize: 11,
    color: '#059669',
    marginTop: 2,
    fontWeight: '500',
  },
  itemNotesText: {
    fontSize: 11,
    color: '#4B5563',
    marginTop: 2,
    fontStyle: 'italic',
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginTop: 4,
  },
  itemActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    padding: 6,
  },
  editIcon: {
    fontSize: 18,
    color: '#3B82F6',
  },
  deleteIcon: {
    fontSize: 18,
    color: '#EF4444',
  },
  emptyListText: {
    textAlign: 'center',
    color: '#6B7280',
    marginTop: 40,
    fontSize: 14,
  },
  detailBanner: {
    backgroundColor: '#E0F2FE',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  detailBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0369A1',
  },
  drawerOverlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  drawerContainer: {
    width: SCREEN_WIDTH * 0.78,
    backgroundColor: '#FFFFFF',
    paddingTop: 54,
    paddingHorizontal: 20,
    height: '100%',
  },
  drawerBackdrop: {
    flex: 1,
  },
  drawerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 24,
  },
  drawerItem: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  drawerItemText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  formSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '92%',
    paddingHorizontal: 20,
    paddingTop: 18,
  },
  formHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  closeText: {
    fontSize: 20,
    color: '#6B7280',
    padding: 4,
  },
  formScrollContent: {
    paddingBottom: 40,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111827',
  },
  notesInput: {
    minHeight: 72,
    paddingTop: 10,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewImage: {
    width: 72,
    height: 72,
    borderRadius: 12,
  },
  photoPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlaceholderText: {
    fontSize: 11,
    color: '#6B7280',
  },
  photoButtons: {
    flex: 1,
    gap: 8,
  },
  photoActionBtn: {
    backgroundColor: '#F3F4F6',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  photoActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  dropdownBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  dropdownBtnText: {
    fontSize: 15,
    color: '#111827',
  },
  dropdownArrow: {
    fontSize: 12,
    color: '#6B7280',
  },
  dropdownMenu: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownOption: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  dropdownOptionText: {
    fontSize: 14,
    color: '#374151',
  },
  dropdownOptionSelected: {
    fontWeight: '700',
    color: '#10B981',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  halfInput: {
    flex: 1,
  },
  wishlistToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
    gap: 8,
  },
  wishlistToggleActive: {
    borderColor: '#EC4899',
    backgroundColor: '#FCE7F3',
  },
  heartIcon: {
    fontSize: 18,
    color: '#6B7280',
  },
  heartIconActive: {
    color: '#EC4899',
  },
  wishlistToggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  wishlistToggleTextActive: {
    color: '#BE185D',
  },
  saveBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 18,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  momBubble: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  momBubbleEmoji: {
    fontSize: 22,
  },
  momBubbleText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  momSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    height: '70%',
    padding: 18,
  },
  chatArea: {
    flex: 1,
    marginVertical: 10,
  },
  chatBubble: {
    padding: 12,
    borderRadius: 14,
    marginBottom: 8,
    maxWidth: '82%',
  },
  momReplyBubble: {
    backgroundColor: '#FEF3C7',
    alignSelf: 'flex-start',
  },
  userBubble: {
    backgroundColor: '#10B981',
    alignSelf: 'flex-end',
  },
  momReplyText: {
    color: '#92400E',
    fontSize: 14,
  },
  userBubbleText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  chatInputRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  sendBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
