package com.chainlesschain.ide.uitest;

/** Use native menu activation so its popup closes before the modal form opens. */
final class ModelMenuScripts {
    private ModelMenuScripts() {}

    static String activateFirst() {
        return """
                (function() {
                  if (!javax.swing.SwingUtilities.isEventDispatchThread())
                    throw new Error('Model menu activation requires EDT');
                  const menu = component;
                  // Robot binds component as a raw Java object; instanceof
                  // would reject it before Rhino wraps method-returned values.
                  if (!java.lang.Class.forName('javax.swing.JPopupMenu').isInstance(menu) || !menu.isShowing()
                      || menu.getComponentCount() === 0)
                    throw new Error('Model menu is not showing');
                  const item = menu.getComponent(0);
                  if (!(item instanceof javax.swing.JMenuItem) || !item.isEnabled())
                    throw new Error('Model menu item is missing or disabled');
                  const action = item.getActionMap().get('doClick');
                  if (action == null || !action.isEnabled())
                    throw new Error('Missing native menu action');
                  // Raw JMenuItem.doClick() skips Swing's menu-selection
                  // teardown and leaves the popup under a modal dialog.
                  // Invoke the real menu action asynchronously so Robot can
                  // drive the modal form while its action is still running.
                  com.intellij.openapi.application.ApplicationManager.getApplication()
                    .invokeLater(new java.lang.Runnable({run:function() {
                      if (!menu.isShowing() || !menu.equals(item.getParent())
                          || !item.isEnabled() || !action.isEnabled())
                        throw new Error('Model menu changed before activation');
                      action.actionPerformed(new java.awt.event.ActionEvent(item,
                        java.awt.event.ActionEvent.ACTION_PERFORMED, item.getActionCommand()));
                    }}));
                })();
                """;
    }
}
