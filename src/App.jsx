import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import {
  Sparkles,
  Search,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Utensils,
  Check,
  Ban,
  Loader2,
  Sprout,
  Salad,
  Flame,
  HeartPulse,
  Pencil,
  Trash2,
} from 'lucide-react';

// eslint-disable-next-line no-unused-vars
const TAILWIND_TAG_SAFELIST = [
  'bg-emerald-50 text-emerald-800 border-emerald-200 text-emerald-600',
  'bg-lime-50 text-lime-800 border-lime-200 text-lime-700',
  'bg-orange-50 text-orange-800 border-orange-200 text-orange-600',
  'bg-teal-50 text-teal-800 border-teal-200 text-teal-600',
];

const ICON_MAP = {
  Sprout,
  Salad,
  Flame,
  Sparkles,
  HeartPulse,
};

export default function App() {
  const [allergenList, setAllergenList] = useState([]);
  const [dietaryList, setDietaryList] = useState([]);
  const [dietaryMeta, setDietaryMeta] = useState({});
  const [categories, setCategories] = useState([]);
  const defaultCategory = categories.includes('Főétel') ? 'Főétel' : (categories[0] || '');

  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Keresés és szűrők állapota
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Összes');
  // allergenFilters: { "Glutén": "exclude" | "include" }
  const [allergenFilters, setAllergenFilters] = useState({});
  // Pozitív étrendi szűrők (tömb, pl. ['Vegán'])
  const [selectedDietaryFilters, setSelectedDietaryFilters] = useState([]);

  // Kártyák lenyitott állapota
  const [expandedCards, setExpandedCards] = useState({});

  // Új étel űrlap állapota
  const [bringerName, setBringerName] = useState('');
  const [dishName, setDishName] = useState('');
  const [category, setCategory] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [selectedBadges, setSelectedBadges] = useState([]);
  const [selectedDietaryTags, setSelectedDietaryTags] = useState([]);
  const [specificAllergensInput, setSpecificAllergensInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiMessage, setAiMessage] = useState('');

  // Éppen szerkesztett étel (null, ha új ételt viszünk fel)
  const [editingDish, setEditingDish] = useState(null);

  // Saját böngészőben létrehozott ételek ID-jai (localStorage-ból)
  const [myDishIds, setMyDishIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('my_christmas_dishes') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    fetchTags();
    fetchDishes();
  }, []);

  async function fetchTags() {
    const { data, error } = await supabase
      .from('tags')
      .select('*');

    if (!error && data) {
      const sortedByName = [...data].sort((a, b) => a.name.localeCompare(b.name, 'hu'));

      setAllergenList(
        sortedByName.filter(t => t.type === 'allergen').map(t => t.name)
      );

      const dietaryItems = sortedByName.filter(t => t.type === 'dietary');
      setDietaryList(dietaryItems.map(t => t.name));

      const meta = {};
      dietaryItems.forEach(t => {
        meta[t.name] = {
          Icon: ICON_MAP[t.icon_name] || Sparkles,
          badgeStyle: t.badge_style || 'bg-emerald-50 text-emerald-800 border-emerald-200',
          iconColor: t.icon_color || 'text-emerald-600',
        };
      });
      setDietaryMeta(meta);

      // Kategóriák rendezése sort_order, majd név alapján
      const categoryItems = data
        .filter(t => t.type === 'category')
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'hu'))
        .map(t => t.name);
      setCategories(categoryItems);
    }
  };

  async function fetchDishes() {
    setLoading(true);
    const { data, error } = await supabase
      .from('dishes')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setDishes(data);
    }
    setLoading(false);
  }

  // 3-állású allergén szűrő váltása: semleges -> kizárás (piros) -> tartalmazza (zöld) -> semleges
  const toggleAllergenFilter = (allergen) => {
    setAllergenFilters((prev) => {
      const current = prev[allergen];
      const next = { ...prev };
      if (!current) {
        next[allergen] = 'exclude'; // Alapból kizárás, mert az érzékenyek ezt használják legtöbbet
      } else if (current === 'exclude') {
        next[allergen] = 'include'; // Második kattintásra: mutasd, amiben ez benne van
      } else {
        delete next[allergen];
      }
      return next;
    });
  };

  // Szűrt ételek kiszámítása
  const filteredDishes = useMemo(() => {
    return dishes.filter((dish) => {
      // 1. Szöveges keresés (étel neve, hozó neve, vagy konkrét összetevő)
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const matchName = dish.dish_name.toLowerCase().includes(q);
        const matchBringer = dish.bringer_name.toLowerCase().includes(q);
        const matchIng = dish.ingredients.toLowerCase().includes(q);
        const matchSpec = (dish.specific_allergens || []).some((a) =>
          a.toLowerCase().includes(q),
        );
        if (!matchName && !matchBringer && !matchIng && !matchSpec)
          return false;
      }

      // 2. Kategória szűrés
      if (selectedCategory !== 'Összes' && dish.category !== selectedCategory) {
        return false;
      }

      // 3. Pozitív és negatív allergén szűrés
      const dishBadges = dish.allergen_badges || [];
      for (const [allergen, mode] of Object.entries(allergenFilters)) {
        if (mode === 'exclude' && dishBadges.includes(allergen)) {
          return false; // Nem akarja látni, de benne van -> kiszűrjük
        }
        if (mode === 'include' && !dishBadges.includes(allergen)) {
          return false; // Kifejezetten ezt keresi, de nincs benne -> kiszűrjük
        }
      }

      // 4. Pozitív étrendi címke szűrés (minden kiválasztott címkének szerepelnie kell)
      const dishDietary = dish.dietary_tags || [];
      for (const tag of selectedDietaryFilters) {
        if (!dishDietary.includes(tag)) {
          return false;
        }
      }

      return true;
    });
  }, [
    dishes,
    searchQuery,
    selectedCategory,
    allergenFilters,
    selectedDietaryFilters,
  ]);

  // AI Allergén elemzés hívása
  const handleAiAnalyze = async () => {
    if (!ingredients.trim()) {
      setAiMessage('Kérlek, előbb írd be az összetevőket!');
      return;
    }
    setIsAnalyzing(true);
    setAiMessage('');

    try {
      const res = await fetch('/.netlify/functions/analyze-allergens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishName, ingredients }),
      });

      if (!res.ok) throw new Error('Szerver hiba');
      const data = await res.json();

      if (data.badges) setSelectedBadges(data.badges);
      if (data.specificAllergens) {
        setSpecificAllergensInput(data.specificAllergens.join(', '));
      }
      if (data.dietaryTags) setSelectedDietaryTags(data.dietaryTags);
      setAiMessage(
        '✨ Az AI bejelölte a talált allergéneket! Ellenőrizd, és ha kell, módosítsd.',
      );
    } catch (err) {
      setAiMessage(
        'Nem sikerült elérni az AI-t, kérlek jelöld be kézzel az allergéneket.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Modal megnyitása ÚJ ételhez
  const openCreateModal = () => {
    setEditingDish(null);
    setBringerName('');
    setDishName('');
    setCategory(defaultCategory);
    setIngredients('');
    setSelectedBadges([]);
    setSelectedDietaryTags([]);
    setSpecificAllergensInput('');
    setAiMessage('');
    setIsModalOpen(true);
  };

  // Modal megnyitása SZERKESZTÉSHEZ
  const openEditModal = (dish) => {
    const isMine = myDishIds.includes(dish.id);
    if (!isMine) {
      const ok = window.confirm(
        `Ezt az ételt (${dish.dish_name}) ${dish.bringer_name} rögzítette. Biztosan szerkeszteni szeretnéd?`,
      );
      if (!ok) return;
    }

    setEditingDish(dish);
    setBringerName(dish.bringer_name);
    setDishName(dish.dish_name);
    setCategory(dish.category || defaultCategory);
    setIngredients(dish.ingredients);
    setSelectedBadges(dish.allergen_badges || []);
    setSelectedDietaryTags(dish.dietary_tags || []);
    setSpecificAllergensInput((dish.specific_allergens || []).join(', '));
    setAiMessage('');
    setIsModalOpen(true);
  };

  // Étel TÖRLÉSE
  const handleDelete = async (dish) => {
    const isMine = myDishIds.includes(dish.id);
    const confirmText = isMine
      ? `Biztosan törlöd a saját fogásodat (${dish.dish_name})?`
      : `Ezt az ételt ${dish.bringer_name} hozza. Biztosan törölni szeretnéd a listából: "${dish.dish_name}"?`;

    if (!window.confirm(confirmText)) return;

    const { error } = await supabase.from('dishes').delete().eq('id', dish.id);

    if (!error) {
      // Ha saját volt, a localStorage-ból is kivesszük
      const updatedIds = myDishIds.filter((id) => id !== dish.id);
      setMyDishIds(updatedIds);
      localStorage.setItem('my_christmas_dishes', JSON.stringify(updatedIds));
      fetchDishes();
    } else {
      alert('Hiba történt a törléskor: ' + error.message);
    }
  };

  // Mentés (Új létrehozása VAGY meglévő frissítése)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!bringerName.trim() || !dishName.trim() || !ingredients.trim()) return;

    setIsSubmitting(true);
    const specificArray = specificAllergensInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      bringer_name: bringerName.trim(),
      dish_name: dishName.trim(),
      category,
      allergen_badges: selectedBadges,
      dietary_tags: selectedDietaryTags,
      specific_allergens: specificArray,
      ingredients: ingredients.trim(),
    };

    let error;

    if (editingDish) {
      // Meglévő étel frissítése
      const res = await supabase
        .from('dishes')
        .update(payload)
        .eq('id', editingDish.id);
      error = res.error;
    } else {
      // Új étel beszúrása + ID mentése a saját eszközre
      const res = await supabase
        .from('dishes')
        .insert([payload])
        .select('id')
        .single();
      error = res.error;

      if (!error && res.data?.id) {
        const updatedIds = [...myDishIds, res.data.id];
        setMyDishIds(updatedIds);
        localStorage.setItem('my_christmas_dishes', JSON.stringify(updatedIds));
      }
    }

    setIsSubmitting(false);

    if (!error) {
      setEditingDish(null);
      setIsModalOpen(false);
      fetchDishes();
    } else {
      alert('Hiba történt a mentéskor: ' + error.message);
    }
  };

  const toggleBadgeInForm = (badge) => {
    setSelectedBadges((prev) =>
      prev.includes(badge) ? prev.filter((b) => b !== badge) : [...prev, badge],
    );
  };

  return (
    <div className='min-h-screen pb-16'>
      {/* Ünnepi Fejléc */}
      <header className='bg-[#163A28] text-[#FAF6F0] border-b-4 border-[#C89B3C] shadow-md'>
        <div className='max-w-5xl mx-auto px-4 py-8 sm:py-10 flex flex-col sm:flex-row items-center justify-between gap-6'>
          <div className='text-center sm:text-left'>
            <h1 className='text-3xl sm:text-4xl font-bold tracking-tight text-white'>
              Ünnepi Terülj-Terülj Asztalkám
            </h1>
            <p className='text-[#D1DFD6] mt-2 text-sm sm:text-base max-w-xl'>
              Nézd meg, ki milyen finomsággal készül, és szűrj nyugodtan az
              allergénekre, hogy mindenki számára biztonságos legyen a lakoma!
            </p>
          </div>

          <button
            onClick={openCreateModal}
            className='shrink-0 bg-[#9E2A2B] hover:bg-[#822021] text-white font-semibold px-6 py-3.5 rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center gap-2.5 border border-[#C89B3C]/40 cursor-pointer'
          >
            <Plus className='w-5 h-5' />
            <span>Étel hozzáadása</span>
          </button>
        </div>
      </header>

      <main className='max-w-5xl mx-auto px-4 mt-8'>
        {/* Kereső és Szűrő Panel */}
        <section className='bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-[#E6DEC8] mb-8'>
          <div className='flex flex-col md:flex-row gap-4 justify-between'>
            {/* Szöveges kereső */}
            <div className='relative flex-1'>
              <Search className='w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2' />
              <input
                type='text'
                placeholder='Keresés ételre, készítőre vagy összetevőre (pl. dió, fahéj)...'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className='w-full pl-11 pr-4 py-2.5 bg-[#FAF6F0] border border-[#DFD5BE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#163A28] text-sm'
              />
            </div>

            {/* Kategória fülek */}
            <div className='flex gap-1.5 overflow-x-auto pb-1'>
              {['Összes', ...categories].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#163A28] text-white'
                      : 'bg-[#FAF6F0] text-gray-700 hover:bg-[#EFE8D8]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Allergén Szűrők */}
          <div className='mt-5 pt-5 border-t border-gray-100'>
            <div className='flex flex-wrap items-center justify-between gap-2 mb-3'>
              <span className='text-xs font-bold uppercase tracking-wider text-gray-500'>
                Allergén szűrés (kattints a váltáshoz):
              </span>
              <div className='flex items-center gap-4 text-xs text-gray-600'>
                <span className='flex items-center gap-1'>
                  <span className='w-2.5 h-2.5 rounded-full bg-red-600 inline-block'></span>{' '}
                  Kizárva (1. katt)
                </span>
                <span className='flex items-center gap-1'>
                  <span className='w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block'></span>{' '}
                  Tartalmazza (2. katt)
                </span>
                {Object.keys(allergenFilters).length > 0 && (
                  <button
                    onClick={() => setAllergenFilters({})}
                    className='text-[#9E2A2B] font-semibold underline cursor-pointer'
                  >
                    Szűrők törlése
                  </button>
                )}
              </div>
            </div>

            <div className='flex flex-wrap gap-2'>
              {allergenList.map((allergen) => {
                const state = allergenFilters[allergen];
                let style =
                  'bg-[#FAF6F0] text-gray-700 border-[#DFD5BE] hover:bg-[#EFE8D8]';
                let icon = null;

                if (state === 'exclude') {
                  style =
                    'bg-red-50 text-red-800 border-red-300 ring-1 ring-red-300 font-semibold';
                  icon = <Ban className='w-3.5 h-3.5 text-red-600' />;
                } else if (state === 'include') {
                  style =
                    'bg-emerald-50 text-emerald-800 border-emerald-300 ring-1 ring-emerald-300 font-semibold';
                  icon = <Check className='w-3.5 h-3.5 text-emerald-600' />;
                }

                return (
                  <button
                    key={allergen}
                    onClick={() => toggleAllergenFilter(allergen)}
                    className={`px-3 py-1.5 rounded-lg text-xs border transition-all flex items-center gap-1.5 cursor-pointer ${style}`}
                  >
                    {icon}
                    <span>{allergen}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Étrendi szűrők (csak pozitív) */}
          <div className='mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-center gap-2'>
            <span className='text-xs font-bold uppercase tracking-wider text-gray-500 mr-1'>
              Étrend / Jellemző:
            </span>
            {dietaryList.map((tag) => {
              const isSelected = selectedDietaryFilters.includes(tag);
              const meta = dietaryMeta[tag];
              const IconComponent = meta?.Icon;
              return (
                <button
                  key={tag}
                  onClick={() =>
                    setSelectedDietaryFilters((prev) =>
                      prev.includes(tag)
                        ? prev.filter((t) => t !== tag)
                        : [...prev, tag],
                    )
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-700 text-white border-emerald-700 font-semibold shadow-xs'
                      : 'bg-[#FAF6F0] text-gray-700 border-[#DFD5BE] hover:bg-[#EFE8D8]'
                  }`}
                >
                  {isSelected ? (
                    <Check className='w-3.5 h-3.5' />
                  ) : (
                    IconComponent && (
                      <IconComponent
                        className={`w-3.5 h-3.5 ${meta.iconColor}`}
                      />
                    )
                  )}
                  <span>{tag}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Találatok száma */}
        <div className='flex items-center justify-between mb-4 px-1'>
          <h2 className='text-xl font-bold text-[#163A28]'>
            Fogások ({filteredDishes.length})
          </h2>
        </div>

        {/* Ételek Listája */}
        {loading ? (
          <div className='flex justify-center py-16'>
            <Loader2 className='w-8 h-8 animate-spin text-[#163A28]' />
          </div>
        ) : filteredDishes.length === 0 ? (
          <div className='bg-white rounded-2xl p-12 text-center border border-[#E6DEC8]'>
            <Utensils className='w-10 h-10 text-gray-300 mx-auto mb-3' />
            <p className='text-gray-600 font-medium'>
              Nincs a szűrésnek megfelelő étel.
            </p>
            <p className='text-sm text-gray-400 mt-1'>
              Próbáld módosítani a szűrőket, vagy tölts fel te egy új fogást!
            </p>
          </div>
        ) : (
          <div className='grid grid-cols-1 md:grid-cols-2 gap-5'>
            {filteredDishes.map((dish) => {
              const isExpanded = !!expandedCards[dish.id];
              const hasSpecific =
                dish.specific_allergens && dish.specific_allergens.length > 0;

              return (
                <article
                  key={dish.id}
                  className='bg-white rounded-2xl p-5 shadow-sm border border-[#E6DEC8] hover:border-[#C89B3C] transition-all flex flex-col justify-between'
                >
                  <div>
                    {/* Fejléc: Kategória, Készítő és Műveletek */}
                    <div className='flex items-center justify-between gap-2 text-xs mb-2'>
                      <div className='flex items-center gap-1.5'>
                        <span className='px-2.5 py-0.5 rounded-md bg-[#FAF6F0] text-[#163A28] font-semibold border border-[#E6DEC8]'>
                          {dish.category}
                        </span>
                        {myDishIds.includes(dish.id) && (
                          <span className='px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-semibold border border-amber-200'>
                            Saját
                          </span>
                        )}
                      </div>

                      <div className='flex items-center gap-2'>
                        <span className='text-gray-500 font-medium'>
                          Hozza:{' '}
                          <strong className='text-gray-800'>
                            {dish.bringer_name}
                          </strong>
                        </span>
                        <div className='flex items-center gap-0.5 ml-1'>
                          <button
                            type='button'
                            onClick={() => openEditModal(dish)}
                            title='Étel szerkesztése'
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              myDishIds.includes(dish.id)
                                ? 'text-gray-600 hover:text-[#163A28] hover:bg-[#FAF6F0]'
                                : 'text-gray-300 hover:text-gray-600 hover:bg-gray-100'
                            }`}
                          >
                            <Pencil className='w-3.5 h-3.5' />
                          </button>
                          <button
                            type='button'
                            onClick={() => handleDelete(dish)}
                            title='Étel törlése'
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              myDishIds.includes(dish.id)
                                ? 'text-gray-600 hover:text-[#9E2A2B] hover:bg-red-50'
                                : 'text-gray-300 hover:text-[#9E2A2B] hover:bg-red-50'
                            }`}
                          >
                            <Trash2 className='w-3.5 h-3.5' />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Étel neve */}
                    <h3 className='text-xl font-bold text-[#1F2937] mb-3'>
                      {dish.dish_name}
                    </h3>

                    {/* Allergén és Étrend Badge-ek */}
                    <div className='flex flex-wrap gap-1.5 mb-4'>
                      {dish.dietary_tags?.map((tag) => {
                        const meta = dietaryMeta[tag] || {
                          Icon: Sparkles,
                          badgeStyle:
                            'bg-emerald-50 text-emerald-800 border-emerald-200',
                          iconColor: 'text-emerald-600',
                        };
                        const IconComponent = meta.Icon;
                        return (
                          <span
                            key={tag}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.badgeStyle}`}
                          >
                            <IconComponent
                              className={`w-3.5 h-3.5 ${meta.iconColor}`}
                            />
                            <span>{tag}</span>
                          </span>
                        );
                      })}
                      {dish.allergen_badges &&
                      dish.allergen_badges.length > 0 ? (
                        dish.allergen_badges.map((badge) => (
                          <span
                            key={badge}
                            className='px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FDF2F2] text-[#9E2A2B] border border-[#F5D0D0]'
                          >
                            {badge}
                          </span>
                        ))
                      ) : (
                        <span className='px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200'>
                          Allergénmentes (jelölés alapján)
                        </span>
                      )}
                    </div>

                    {/* Összetevők doboz - Allergének elöl félkövérrel */}
                    <div className='bg-[#FAF6F0] rounded-xl p-3.5 text-sm text-gray-700 border border-[#EFE8D8]'>
                      <div className={`${!isExpanded ? 'line-clamp-2' : ''}`}>
                        {hasSpecific && (
                          <span className='text-[#9E2A2B]'>
                            <strong>
                              Allergének: {dish.specific_allergens.join(', ')}
                              .{' '}
                            </strong>
                          </span>
                        )}
                        <span className='text-gray-600'>
                          Összetevők: {dish.ingredients}
                        </span>
                      </div>

                      <button
                        onClick={() =>
                          setExpandedCards((prev) => ({
                            ...prev,
                            [dish.id]: !isExpanded,
                          }))
                        }
                        className='mt-2 text-xs font-semibold text-[#163A28] hover:underline flex items-center gap-1 cursor-pointer'
                      >
                        {isExpanded ? (
                          <>
                            Kevesebb mutatása{' '}
                            <ChevronUp className='w-3.5 h-3.5' />
                          </>
                        ) : (
                          <>
                            Teljes lista megnyitása{' '}
                            <ChevronDown className='w-3.5 h-3.5' />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Új étel felvitele Modal */}
      {isModalOpen && (
        <div className='fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4'>
          <div className='bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#E6DEC8] overflow-hidden'>
            {/* Fix fejléc */}
            <div className='flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0 bg-white'>
              <h3 className='text-xl sm:text-2xl font-bold text-[#163A28]'>
                {editingDish ? 'Fogás szerkesztése' : 'Új fogás hozzáadása'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className='p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 cursor-pointer'
              >
                <X className='w-5 h-5' />
              </button>
            </div>

            {/* Görgethető űrlap tartalom */}
            <form
              onSubmit={handleSubmit}
              className='p-6 overflow-y-auto space-y-4'
            >
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
                <div>
                  <label className='block text-xs font-bold uppercase text-gray-600 mb-1'>
                    Te neved *
                  </label>
                  <input
                    required
                    type='text'
                    placeholder='pl. Szabó Eszter'
                    value={bringerName}
                    onChange={(e) => setBringerName(e.target.value)}
                    className='w-full px-3.5 py-2 bg-[#FAF6F0] border border-[#DFD5BE] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#163A28]'
                  />
                </div>
                <div>
                  <label className='block text-xs font-bold uppercase text-gray-600 mb-1'>
                    Kategória
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className='w-full px-3.5 py-2 bg-[#FAF6F0] border border-[#DFD5BE] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#163A28]'
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className='block text-xs font-bold uppercase text-gray-600 mb-1'>
                  Étel neve *
                </label>
                <input
                  required
                  type='text'
                  placeholder='pl. Mézeskalácsos tiramisu'
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  className='w-full px-3.5 py-2 bg-[#FAF6F0] border border-[#DFD5BE] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#163A28]'
                />
              </div>

              <div>
                <label className='block text-xs font-bold uppercase text-gray-600 mb-1'>
                  Összetevők listája *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder='Sorold fel az összetevőket (pl. mascarpone, babapiskóta, tojás, kávé, kakaópor, rumaroma, cukor)...'
                  value={ingredients}
                  onChange={(e) => setIngredients(e.target.value)}
                  className='w-full px-3.5 py-2 bg-[#FAF6F0] border border-[#DFD5BE] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#163A28]'
                />

                <div className='mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50/80 p-3 rounded-xl border border-amber-200/80'>
                  <p className='text-xs text-amber-900 leading-relaxed'>
                    Nem szeretnéd kézzel bejelölni az allergéneket? Írd be az
                    összetevőket, és kattints az AI gombra. (Utána
                    felülbírálhatod az eredményt)
                  </p>
                  <button
                    type='button'
                    onClick={handleAiAnalyze}
                    disabled={isAnalyzing}
                    className='shrink-0 inline-flex items-center justify-center gap-1.5 text-xs font-bold bg-[#C89B3C] hover:bg-[#B3872E] active:scale-98 text-white px-4 py-2 rounded-lg shadow-xs hover:shadow transition-all cursor-pointer disabled:opacity-50'
                  >
                    {isAnalyzing ? (
                      <Loader2 className='w-3.5 h-3.5 animate-spin' />
                    ) : (
                      <Sparkles className='w-3.5 h-3.5' />
                    )}
                    <span>
                      {isAnalyzing
                        ? 'Elemzés folyamatban...'
                        : 'AI allergén felismerés'}
                    </span>
                  </button>
                </div>

                {aiMessage && (
                  <p className='text-xs font-medium text-emerald-800 bg-emerald-50 p-2.5 rounded-lg mt-2 border border-emerald-200'>
                    {aiMessage}
                  </p>
                )}
              </div>

              <div>
                <label className='block text-xs font-bold uppercase text-gray-600 mb-1.5'>
                  Allergén kategóriák (Badge-ek)
                </label>
                <div className='flex flex-wrap gap-1.5'>
                  {allergenList.map((badge) => {
                    const active = selectedBadges.includes(badge);
                    return (
                      <button
                        type='button'
                        key={badge}
                        onClick={() => toggleBadgeInForm(badge)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#9E2A2B] text-white border-[#9E2A2B]'
                            : 'bg-[#FAF6F0] text-gray-700 border-[#DFD5BE]'
                        }`}
                      >
                        {badge}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className='block text-xs font-bold uppercase text-gray-600 mb-1.5'>
                  Étrendi címkék
                </label>
                <div className='flex flex-wrap gap-1.5'>
                  {dietaryList.map((tag) => {
                    const active = selectedDietaryTags.includes(tag);
                    const meta = dietaryMeta[tag];
                    const IconComponent = meta?.Icon;
                    return (
                      <button
                        type='button'
                        key={tag}
                        onClick={() =>
                          setSelectedDietaryTags((prev) =>
                            prev.includes(tag)
                              ? prev.filter((t) => t !== tag)
                              : [...prev, tag],
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-[#FAF6F0] text-gray-700 border-[#DFD5BE]'
                        }`}
                      >
                        {IconComponent && (
                          <IconComponent
                            className={`w-3.5 h-3.5 ${active ? 'text-white' : meta.iconColor}`}
                          />
                        )}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className='block text-xs font-bold uppercase text-gray-600 mb-1'>
                  Pontos allergén összetevők (vesszővel elválasztva)
                </label>
                <input
                  type='text'
                  placeholder='pl. búzaliszt, mascarpone, tojás (ez jelenik meg félkövérrel elöl)'
                  value={specificAllergensInput}
                  onChange={(e) => setSpecificAllergensInput(e.target.value)}
                  className='w-full px-3.5 py-2 bg-[#FAF6F0] border border-[#DFD5BE] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#163A28]'
                />
              </div>

              <div className='pt-3 flex justify-end gap-3 border-t border-gray-100'>
                <button
                  type='button'
                  onClick={() => setIsModalOpen(false)}
                  className='px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer'
                >
                  Mégse
                </button>
                <button
                  type='submit'
                  disabled={isSubmitting}
                  className='px-6 py-2 bg-[#163A28] hover:bg-[#102B1E] text-white text-sm font-semibold rounded-xl shadow-md cursor-pointer disabled:opacity-50'
                >
                  {isSubmitting
                    ? 'Mentés...'
                    : editingDish
                      ? 'Változtatások mentése'
                      : 'Étel mentése'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
