import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import Footer from './Footer.jsx';
import CartDrawer from './CartDrawer.jsx';
import BottomNav from './BottomNav.jsx';
import PWAStatus from './PWAStatus.jsx';
import { useRestaurant } from '../api/hooks.js';

const HIDE_BOTTOM_NAV_ON = ['/qr', '/order-success', '/login', '/register', '/logout', '/table'];

export default function Layout() {
  const { pathname } = useLocation();
  const { data: restaurant } = useRestaurant();
  const hideBottomNav = HIDE_BOTTOM_NAV_ON.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (restaurant?.name) {
      document.title = restaurant.name;
    }
  }, [restaurant?.name]);

  return (
    <div className="flex min-h-screen flex-col bg-coal-900">
      <Navbar />
      <main className={`flex-1 ${hideBottomNav ? '' : 'pb-24 md:pb-0'}`}>
        <Outlet />
      </main>
      <div className="hidden md:block"><Footer /></div>
      <CartDrawer />
      {!hideBottomNav && <BottomNav />}
      <PWAStatus />
    </div>
  );
}
